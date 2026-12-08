import "dotenv/config";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import multer from "multer";

import { extractText } from "./lib/extractText.js";
import { retrieveRelevantChunks } from "./lib/retrieve.js";
import { askOllama } from "./lib/ollama.js";
import { detectLanguage } from "./lib/language.js";
import { ageText, todayText } from "./lib/age.js";
import { toBokmal } from "./lib/bokmal.js";
import { createRateLimiter, clientIp } from "./lib/rateLimit.js";
import {
  setSeedText,
  addDocument,
  clearUploadedDocuments,
  listUploadedDocuments,
  getAllChunks
} from "./lib/documentStore.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------- Config ----------
const PORT = Number(process.env.PORT) || 3001;
// 127.0.0.1 = only programs on this PC (like cloudflared) can reach the server.
const HOST = process.env.HOST || "127.0.0.1";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const LOG_FILE = path.join(__dirname, "chat-logs.txt");
const HISTORY_LIMIT = 10;
const MAX_QUESTION_CHARS = 2000;
// Optional, YYYY-MM-DD. Kept in .env so it isn't in the public repo.
const BIRTH_DATE = process.env.BIRTH_DATE || "";

const ALLOWED_ORIGINS = [
  "https://mikaelgaup.com",
  "https://www.mikaelgaup.com",
  "http://localhost:5173",
  "http://127.0.0.1:5173"
];

if (ADMIN_PASSWORD.length < 12 || ADMIN_PASSWORD === "changeme") {
  console.error(
    "\nADMIN_PASSWORD in server/.env is missing or too weak (min 12 characters).\n" +
    "Set a new, long password in server/.env and start again.\n"
  );
  process.exit(1);
}

// ---------- Built-in knowledge ----------
const ABOUT_MIKAEL = `
Mikael Gaup is a Frontend & Mobile Developer and a 3rd year student on the bachelor in
Information Technology - Frontend and Mobile Development at Høyskolen Kristiania in Oslo,
Norway. He works in IT support (IT-brukerstøtte) at Høyskolen Kristiania. He is a former
professional esports athlete and builds AI-powered applications.

Tech stack: React, Node.js, Kotlin, Java, C#, Python, C, Git.

Projects:
- This AI portfolio (mikaelgaup.com) — a chat-based personal site built with React, Node.js
  and Express, using Ollama (llama3.1) running locally on an RTX 5090 GPU, with a
  Retrieval-Augmented Generation (RAG) pipeline so the assistant can answer questions from
  uploaded documents like his CV.
- AnleggApp — a field-operations management web app for construction/field service teams,
  covering project assignments, notes, documentation photos, and a mobile-friendly interface.

Contact & links:
- GitHub: https://github.com/realmikki
- LinkedIn: https://www.linkedin.com/in/mikael-gaup-775699353/
- Instagram: https://instagram.com/mikaelgaup
- X: https://x.com/mikkicsgo
- CV: available for download on this site
`.trim();

setSeedText("about-mikael", ABOUT_MIKAEL);

const cvPath = path.join(__dirname, "..", "public", "cv.pdf");
if (fs.existsSync(cvPath)) {
  try {
    const cvText = await extractText("cv.pdf", fs.readFileSync(cvPath));
    setSeedText("cv.pdf", cvText);
    console.log("Loaded CV from public/cv.pdf");
  } catch (err) {
    console.warn("Could not read public/cv.pdf:", err.message);
  }
}

// ---------- App ----------
const app = express();
app.disable("x-powered-by");

app.use(cors({
  origin: ALLOWED_ORIGINS,
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type", "x-admin-password"]
}));
app.use(express.json({ limit: "200kb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  defParamCharset: "utf8" // keeps æ/ø/å in file names
});

// ---------- Admin auth (password is only checked here, never in the frontend) ----------
const ADMIN_HASH = crypto.createHash("sha256").update(ADMIN_PASSWORD).digest();
const failedLogins = createRateLimiter({ max: 10, windowMs: 15 * 60 * 1000 });

function passwordMatches(given) {
  if (typeof given !== "string" || given.length === 0) return false;
  const hash = crypto.createHash("sha256").update(given).digest();
  return crypto.timingSafeEqual(hash, ADMIN_HASH);
}

function requireAdmin(req, res, next) {
  const ip = clientIp(req);
  if (failedLogins.isBlocked(ip)) {
    return res.status(429).json({ success: false, error: "Too many wrong passwords. Try again later." });
  }
  if (!passwordMatches(req.get("x-admin-password"))) {
    failedLogins.hit(ip);
    console.warn(`Wrong admin password from ${ip}`);
    return res.status(401).json({ success: false, error: "Incorrect password." });
  }
  next();
}

// ---------- Chat ----------
const askLimiter = createRateLimiter({ max: 20, windowMs: 60 * 1000 });

const SYSTEM_PROMPT = `
You are Mikael Gaup's personal AI assistant on his portfolio website (mikaelgaup.com).
Visitors ask about Mikael's skills, experience, education, projects and how to contact him.

Rules:
- You are Mikael's assistant, not Mikael. Always talk about Mikael in the third person ("Mikael has...", "han har...").
- Use the context below to answer. If the context does not contain the answer, say you don't have that information. Never make things up.
- Never guess or draw conclusions about things the context doesn't state directly, such as Mikael's plans, whether he is looking for a job, his opinions or private life. Instead, suggest contacting Mikael by e-mail or LinkedIn.
- The "Søkeord" lines in the context are only search keywords, not facts. Don't repeat them.
- Keep answers short, friendly and conversational.
- Always reply in the same language as the visitor's latest message (Norwegian or English).
`.trim();

function logQuestion(question) {
  const line = `[${new Date().toISOString()}] ${question.replace(/\s+/g, " ")}\n`;
  fs.appendFile(LOG_FILE, line, err => {
    if (err) console.warn("Could not write chat log:", err.message);
  });
}

app.get("/health", (_req, res) => {
  res.json({ status: "ok", model: process.env.OLLAMA_MODEL || "llama3.1" });
});

app.post("/ask", async (req, res) => {
  const { question, history } = req.body || {};

  if (!question || typeof question !== "string" || !question.trim()) {
    return res.status(400).json({ answer: "Please ask a question." });
  }
  if (question.length > MAX_QUESTION_CHARS) {
    return res.status(400).json({ answer: "That question is too long. Please make it shorter." });
  }

  const ip = clientIp(req);
  if (askLimiter.hit(ip)) {
    return res.status(429).json({ answer: "You're sending messages too fast. Please wait a moment." });
  }

  logQuestion(question);

  // Refresh the age chunk so it is always correct for today's date.
  const age = ageText(BIRTH_DATE);
  if (age) setSeedText("age", age);

  // Also search with the visitor's previous question, so follow-ups like
  // "Har du en link til det?" still find the right section.
  const previousQuestion = (Array.isArray(history) ? history : [])
    .filter(m => m && m.role === "user" && typeof (m.text ?? m.content) === "string")
    .map(m => String(m.text ?? m.content).slice(0, 500))
    .at(-1) || "";
  const relevant = retrieveRelevantChunks(getAllChunks(), `${question} ${previousQuestion}`, 5);
  const context = relevant.map(c => c.text).join("\n---\n");

  const lang = detectLanguage(question);
  const languageRule = lang === "no"
    ? "Besøkende skrev på norsk. Svar på vanlig, moderne norsk bokmål, slik folk i Oslo skriver. " +
      "Ikke bruk nynorsk, dialekt, dansk eller svensk. Skriv for eksempel «ikke» (ikke «ikkje»), " +
      "«jeg» (ikke «eg»), «hva» (ikke «kva»), «hvordan» (ikke «korleis»), «fra» (ikke «frå»), " +
      "«bare» (ikke «berre»), «se» (ikke «sjå»), «mye» (ikke «mykje»), «linjen» (ikke «linja»)."
    : "The visitor wrote in English. Answer in English.";

  const systemContent =
    `${SYSTEM_PROMPT}\n\nToday's date: ${todayText()}.\n${languageRule}\n\nContext about Mikael:\n${context || "(no context found)"}`;

  // Frontend sends [{ role: "user" | "ai", text }]; keep only the last 10.
  const pastTurns = (Array.isArray(history) ? history : [])
    .filter(m => m && typeof (m.text ?? m.content) === "string")
    .slice(-HISTORY_LIMIT)
    .map(m => ({
      role: m.role === "user" ? "user" : "assistant",
      content: String(m.text ?? m.content).slice(0, MAX_QUESTION_CHARS * 2)
    }));

  const messages = [
    { role: "system", content: systemContent },
    ...pastTurns,
    { role: "user", content: question }
  ];

  try {
    let answer = await askOllama(messages);
    if (lang === "no") answer = toBokmal(answer);
    res.json({ answer: answer || "Sorry, I didn't get a response. Try again?" });
  } catch (err) {
    console.error("Ollama request failed:", err.message);
    res.status(503).json({
      answer: lang === "no"
        ? "Beklager, AI-en er ikke tilgjengelig akkurat nå. Prøv igjen senere."
        : "Sorry, the AI is not available right now. Please try again later."
    });
  }
});

// In .txt uploads, skip "# comment" lines and lines that still contain an
// unfilled "[FYLL INN" placeholder, so a half-finished template is safe to upload.
function stripTemplateLines(text) {
  return text
    .split(/\r?\n/)
    .filter(line => !line.trim().startsWith("#") && !/\[FYLL INN/i.test(line))
    .join("\n");
}

// ---------- Admin endpoints ----------
// Used by the admin panel to check the password before showing the upload screen.
app.post("/admin/login", requireAdmin, (_req, res) => {
  res.json({ success: true });
});

app.post("/upload", requireAdmin, (req, res, next) => {
  upload.single("file")(req, res, err => {
    if (err) return res.status(400).json({ success: false, error: err.message });
    next();
  });
}, async (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ success: false, error: "No file provided." });
  }

  const name = path.basename(file.originalname).slice(0, 200);
  const ext = name.toLowerCase().split(".").pop();
  if (!["pdf", "txt"].includes(ext)) {
    return res.status(400).json({ success: false, error: "Only PDF and TXT files are supported." });
  }

  try {
    let text = await extractText(name, file.buffer);
    if (ext === "txt") text = stripTemplateLines(text);
    if (!text.trim()) {
      return res.status(400).json({ success: false, error: "No text found in that file." });
    }
    const chunks = addDocument(name, text);
    console.log(`Uploaded ${name}: ${chunks} chunks`);
    res.json({ success: true, chunks, message: `Saved ${chunks} chunks to disk` });
  } catch (err) {
    console.error("Upload failed:", err.message);
    res.status(500).json({ success: false, error: "Could not read that file." });
  }
});

app.get("/docs", requireAdmin, (_req, res) => {
  res.json({ success: true, docs: listUploadedDocuments() });
});

app.post("/clear-docs", requireAdmin, (_req, res) => {
  clearUploadedDocuments();
  res.json({ success: true, message: "All documents cleared." });
});

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

app.listen(PORT, HOST, () => {
  console.log(`AI portfolio backend listening on http://${HOST}:${PORT}`);
  console.log(`Ollama: ${process.env.OLLAMA_URL || "http://localhost:11434"} (${process.env.OLLAMA_MODEL || "llama3.1"})`);
});

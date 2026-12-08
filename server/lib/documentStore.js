import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { chunkText } from "./chunk.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORE_PATH = path.join(__dirname, "..", "data", "uploaded-docs.json");

// Seed chunks (built-in profile info + CV) are always present and never cleared.
let seedChunks = [];

// Admin-uploaded documents: [{ name, chunks: [string] }], persisted to disk.
let uploadedDocs = loadFromDisk();

function loadFromDisk() {
  try {
    const raw = fs.readFileSync(STORE_PATH, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveToDisk() {
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  // Write to a temp file first, then rename, so a crash can't leave a half-written file.
  const tmp = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(uploadedDocs, null, 2));
  fs.renameSync(tmp, STORE_PATH);
}

export function setSeedText(name, text) {
  seedChunks = seedChunks.filter(c => c.source !== name);
  for (const text_ of chunkText(text)) {
    seedChunks.push({ source: name, text: text_ });
  }
}

export function addDocument(name, text) {
  const chunks = chunkText(text);
  uploadedDocs = uploadedDocs.filter(d => d.name !== name);
  uploadedDocs.push({ name, chunks });
  saveToDisk();
  return chunks.length;
}

export function clearUploadedDocuments() {
  uploadedDocs = [];
  saveToDisk();
}

export function listUploadedDocuments() {
  return uploadedDocs.map(d => ({ name: d.name, chunks: d.chunks.length }));
}

export function getAllChunks() {
  const fromUploads = uploadedDocs.flatMap(d =>
    d.chunks.map(text => ({ source: d.name, text }))
  );
  return [...seedChunks, ...fromUploads];
}

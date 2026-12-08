const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.1";
const TIMEOUT_MS = 120_000;

/**
 * Sends a chat request to the local Ollama server.
 * messages: [{ role: "system" | "user" | "assistant", content: string }]
 */
export async function askOllama(messages) {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages,
      stream: false,
      keep_alive: "30m",
      options: { temperature: 0.3, num_ctx: 8192 }
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Ollama returned ${res.status}: ${body}`);
  }

  const data = await res.json();
  return data?.message?.content?.trim() || "";
}

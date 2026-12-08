const MAX_CHUNK_CHARS = 800;

/**
 * Splits text into paragraph-sized chunks, further breaking up any
 * paragraph that's too long so each chunk stays retrieval-sized.
 */
export function chunkText(text) {
  const paragraphs = text
    .split(/\r?\n\s*\r?\n/)
    .map(p => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const chunks = [];
  for (const paragraph of paragraphs) {
    if (paragraph.length <= MAX_CHUNK_CHARS) {
      chunks.push(paragraph);
      continue;
    }

    const sentences = paragraph.split(/(?<=[.!?])\s+/);
    let current = "";
    for (const sentence of sentences) {
      if (current && (current.length + sentence.length + 1) > MAX_CHUNK_CHARS) {
        chunks.push(current.trim());
        current = sentence;
      } else {
        current = current ? `${current} ${sentence}` : sentence;
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }

  return chunks;
}

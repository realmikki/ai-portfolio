import pdfParse from "pdf-parse";

export async function extractText(filename, buffer) {
  const ext = filename.toLowerCase().split(".").pop();

  if (ext === "pdf") {
    const data = await pdfParse(buffer);
    return data.text;
  }

  if (ext === "txt") {
    return buffer.toString("utf-8");
  }

  throw new Error("Unsupported file type. Only PDF and TXT are supported.");
}

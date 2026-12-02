export type PageText = { page: number; text: string };
export type Chunk = { page: number; text: string };

export function chunkPages(pages: PageText[], size = 1200, overlap = 200): Chunk[] {
  if (!Number.isInteger(size) || !Number.isInteger(overlap) || size <= 0 || overlap < 0 || overlap >= size) {
    throw new Error("Invalid chunk size or overlap.");
  }
  const chunks: Chunk[] = [];
  for (const page of pages) {
    const text = page.text.replace(/\s+/g, " ").trim();
    for (let start = 0; start < text.length; start += size - overlap) {
      const part = text.slice(start, start + size).trim();
      if (part) chunks.push({ page: page.page, text: part });
      if (start + size >= text.length) break;
    }
  }
  return chunks;
}

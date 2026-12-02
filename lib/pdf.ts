import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { chunkPages } from "./text.ts";

export async function extractPdf(data: Uint8Array) {
  const task = getDocument({ data, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 150) throw new Error("PDFs must have 150 pages or fewer.");
    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push({
        page: pageNumber,
        text: content.items.map((item) => "str" in item ? item.str : "").join(" "),
      });
      page.cleanup();
    }
    const chunks = chunkPages(pages);
    if (!chunks.length) throw new Error("No text found. Scanned PDFs require OCR, which is not supported yet.");
    if (chunks.length > 300) throw new Error("PDF contains too much text to process (maximum 300 passages).");
    return { pages: pdf.numPages, chunks };
  } finally {
    await task.destroy();
  }
}

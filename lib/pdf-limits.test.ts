import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDocument: vi.fn(),
  destroy: vi.fn(),
  getPage: vi.fn(),
  cleanup: vi.fn(),
  getTextContent: vi.fn(),
}));

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({ getDocument: mocks.getDocument }));

import { extractPdf } from "./pdf";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getPage.mockResolvedValue({ getTextContent: mocks.getTextContent, cleanup: mocks.cleanup });
});

describe("extractPdf limits and cleanup", () => {
  test("rejects PDFs with more than 150 pages and destroys the parser", async () => {
    mocks.getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 151, getPage: mocks.getPage }),
      destroy: mocks.destroy,
    });
    await expect(extractPdf(new Uint8Array())).rejects.toThrow("PDFs must have 150 pages or fewer.");
    expect(mocks.getPage).not.toHaveBeenCalled();
    expect(mocks.destroy).toHaveBeenCalledOnce();
  });

  test.each([
    [300_200, 300],
    [300_201, 301],
  ])("enforces the passage limit for %i characters", async (length, count) => {
    mocks.getTextContent.mockResolvedValue({ items: [{ str: "x".repeat(length) }] });
    mocks.getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 1, getPage: mocks.getPage }),
      destroy: mocks.destroy,
    });
    if (count === 300) {
      const result = await extractPdf(new Uint8Array());
      expect(result.chunks).toHaveLength(300);
      expect(result.pages).toBe(1);
    } else {
      await expect(extractPdf(new Uint8Array())).rejects.toThrow("PDF contains too much text to process (maximum 300 passages).");
    }
    expect(mocks.cleanup).toHaveBeenCalledOnce();
    expect(mocks.destroy).toHaveBeenCalledOnce();
  });

  test("destroys the parser when loading fails", async () => {
    mocks.getDocument.mockReturnValue({ promise: Promise.reject(new Error("invalid PDF")), destroy: mocks.destroy });
    await expect(extractPdf(new Uint8Array())).rejects.toThrow("invalid PDF");
    expect(mocks.destroy).toHaveBeenCalledOnce();
  });
});

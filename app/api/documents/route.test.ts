import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connection: vi.fn(),
  query: vi.fn(),
  connect: vi.fn(),
  clientQuery: vi.fn(),
  release: vi.fn(),
  extractPdf: vi.fn(),
  embed: vi.fn(),
  vector: vi.fn(),
}));

vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("@/lib/db", () => ({ db: () => ({ query: mocks.query, connect: mocks.connect }) }));
vi.mock("@/lib/pdf", () => ({ extractPdf: mocks.extractPdf }));
vi.mock("@/lib/ai", () => ({ embed: mocks.embed, vector: mocks.vector }));

import { GET, POST } from "./route";

function upload(file?: File) {
  const form = new FormData();
  if (file) form.set("file", file);
  return new Request("http://localhost/api/documents", { method: "POST", body: form });
}

function pdf(content = "%PDF-example") {
  return new File([content], "example.pdf", { type: "application/pdf" });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.connect.mockResolvedValue({ query: mocks.clientQuery, release: mocks.release });
  mocks.vector.mockReturnValue("[1]");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/documents", () => {
  test("returns the document list", async () => {
    const documents = [{ id: "doc-1", filename: "example.pdf", status: "ready" }];
    mocks.query.mockResolvedValue({ rows: documents });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ documents });
    expect(mocks.connection).toHaveBeenCalledOnce();
  });

  test("reports database failures", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.query.mockRejectedValue(new Error("database unavailable"));
    const response = await GET();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not load documents. Check the server configuration." });
    expect(log).toHaveBeenCalled();
  });
});

describe("POST /api/documents", () => {
  test("rejects missing and non-PDF files", async () => {
    for (const file of [undefined, new File(["text"], "notes.txt")]) {
      const response = await POST(upload(file));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "Choose a PDF file." });
    }
    expect(mocks.query).not.toHaveBeenCalled();
  });

  test("rejects empty or oversized PDFs", async () => {
    for (const file of [pdf(""), pdf("x".repeat(10 * 1024 * 1024 + 1))]) {
      const response = await POST(upload(file));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "PDF must be between 1 byte and 10 MB." });
    }
    expect(mocks.query).not.toHaveBeenCalled();
  });

  test("rejects files without the PDF signature", async () => {
    const response = await POST(upload(pdf("not a PDF")));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "This file is not a valid PDF." });
    expect(mocks.query).not.toHaveBeenCalled();
  });

  test("embeds passages in batches and commits a ready document", async () => {
    const chunks = Array.from({ length: 51 }, (_, index) => ({ page: 1, text: `passage ${index}` }));
    mocks.extractPdf.mockResolvedValue({ pages: 1, chunks });
    mocks.embed.mockImplementation(async (texts: string[]) => texts.map(() => [1]));
    const response = await POST(upload(pdf()));
    expect(response.status).toBe(201);
    const { id } = await response.json();
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(mocks.query).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO documents"),
      [id, "example.pdf", Buffer.from("%PDF-example")],
    );
    expect(mocks.embed).toHaveBeenCalledTimes(2);
    expect(mocks.embed).toHaveBeenNthCalledWith(1, chunks.slice(0, 50).map((chunk) => chunk.text));
    expect(mocks.embed).toHaveBeenNthCalledWith(2, ["passage 50"]);
    expect(mocks.clientQuery).toHaveBeenNthCalledWith(1, "BEGIN");
    expect(mocks.clientQuery).toHaveBeenNthCalledWith(2, expect.stringContaining("INSERT INTO document_chunks"), [id, 1, "passage 0", "[1]"]);
    expect(mocks.clientQuery).toHaveBeenNthCalledWith(53, expect.stringContaining("status = 'ready'"), [id, 1]);
    expect(mocks.clientQuery).toHaveBeenNthCalledWith(54, "COMMIT");
    expect(mocks.release).toHaveBeenCalledOnce();
  });

  test.each([
    ["No text found. Scanned PDFs require OCR.", "No text found. Scanned PDFs require OCR."],
    ["parser error", "Could not read this PDF. It may be damaged or password-protected."],
  ])("marks extraction failures as failed: %s", async (message, expected) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.extractPdf.mockRejectedValue(new Error(message));
    const response = await POST(upload(pdf()));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: expected });
    expect(mocks.query).toHaveBeenLastCalledWith(
      expect.stringContaining("status = 'failed'"),
      [expect.any(String), expected],
    );
    expect(mocks.embed).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
  });

  test("marks a document failed when the embedding count does not match", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.extractPdf.mockResolvedValue({ pages: 1, chunks: [{ page: 1, text: "passage" }] });
    mocks.embed.mockResolvedValue([]);
    const response = await POST(upload(pdf()));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not process the PDF. Check the server configuration and logs." });
    expect(mocks.query).toHaveBeenLastCalledWith(
      expect.stringContaining("status = 'failed'"),
      [expect.any(String), "Processing failed. Check the server logs and try uploading again."],
    );
    expect(mocks.connect).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
  });

  test("rolls back and marks the document failed when a chunk insert fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.extractPdf.mockResolvedValue({ pages: 1, chunks: [{ page: 1, text: "passage" }] });
    mocks.embed.mockResolvedValue([[1]]);
    mocks.clientQuery.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("insert failed"));
    const response = await POST(upload(pdf()));
    expect(response.status).toBe(500);
    expect(mocks.clientQuery).toHaveBeenLastCalledWith("ROLLBACK");
    expect(mocks.release).toHaveBeenCalledOnce();
    expect(mocks.query).toHaveBeenLastCalledWith(
      expect.stringContaining("status = 'failed'"),
      [expect.any(String), "Processing failed. Check the server logs and try uploading again."],
    );
    expect(log).toHaveBeenCalled();
  });
});

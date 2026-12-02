import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: () => ({ query: mocks.query }) }));

import { GET } from "./route";

const id = "12345678-1234-1234-1234-123456789abc";

function getFile(documentId: string) {
  return GET(new Request("http://localhost/api/documents/file"), { params: Promise.resolve({ id: documentId }) });
}

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.restoreAllMocks());

describe("GET /api/documents/[id]/file", () => {
  test("rejects invalid IDs without querying the database", async () => {
    const response = await getFile("not-an-id");
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid document ID." });
    expect(mocks.query).not.toHaveBeenCalled();
  });

  test("returns 404 when no ready document exists", async () => {
    mocks.query.mockResolvedValue({ rows: [] });
    const response = await getFile(id);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Document not found." });
    expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining("status = 'ready'"), [id]);
  });

  test("returns PDF bytes and safe inline response headers", async () => {
    const content = Buffer.from("%PDF-example");
    mocks.query.mockResolvedValue({ rows: [{ content }] });
    const response = await getFile(id);
    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(content);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe("inline");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  test("reports database failures", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.query.mockRejectedValue(new Error("database unavailable"));
    const response = await getFile(id);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not load PDF." });
    expect(log).toHaveBeenCalled();
  });
});

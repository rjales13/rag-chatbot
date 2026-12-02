import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  embed: vi.fn(),
  vector: vi.fn(),
  complete: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ db: () => ({ query: mocks.query }) }));
vi.mock("@/lib/ai", () => ({
  embed: mocks.embed,
  vector: mocks.vector,
  ai: () => ({ chat: { completions: { create: mocks.complete } } }),
}));

import { POST } from "./route";

function request(body: string) {
  return new Request("http://localhost/api/chat", { method: "POST", body });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("chat API", () => {
  test("rejects malformed or invalid questions before accessing dependencies", async () => {
    const invalid = ["{", "null", JSON.stringify({ question: "  " }), JSON.stringify({ question: "x".repeat(2001) })];
    for (const body of invalid) {
      expect((await POST(request(body))).status).toBe(400);
    }
    expect(mocks.query).not.toHaveBeenCalled();
  });

  test("requires a ready document", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [{ count: "0" }] });
    const response = await POST(request(JSON.stringify({ question: "What is this?" })));
    expect(response.status).toBe(409);
    expect(mocks.embed).not.toHaveBeenCalled();
  });

  test("returns only cited sources for a trimmed question", async () => {
    mocks.query
      .mockResolvedValueOnce({ rows: [{ count: "1" }] })
      .mockResolvedValueOnce({ rows: [
        { document_id: "one", filename: "one.pdf", page_number: 1, content: "First" },
        { document_id: "two", filename: "two.pdf", page_number: 3, content: "Second" },
      ] });
    mocks.embed.mockResolvedValue([[1, 2]]);
    mocks.vector.mockReturnValue("[1,2]");
    mocks.complete.mockResolvedValue({ choices: [{ message: { content: "  Answer [2].  " } }] });

    const response = await POST(request(JSON.stringify({ question: "  Question?  " })));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      answer: "Answer [2].",
      sources: [{ number: 2, documentId: "two", filename: "two.pdf", page: 3 }],
    });
    expect(mocks.embed).toHaveBeenCalledWith(["Question?"]);
    expect(mocks.query.mock.calls[1][1]).toEqual(["[1,2]"]);
  });

  test("returns a safe fallback when no passages are found", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [{ count: "1" }] }).mockResolvedValueOnce({ rows: [] });
    mocks.embed.mockResolvedValue([[1]]);
    const response = await POST(request(JSON.stringify({ question: "Question?" })));
    expect(await response.json()).toEqual({
      answer: "I couldn't find any passages to answer that question.",
      sources: [],
    });
    expect(mocks.complete).not.toHaveBeenCalled();
  });

  test("rejects invalid citations from the provider", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [{ count: "1" }] }).mockResolvedValueOnce({
      rows: [{ document_id: "one", filename: "one.pdf", page_number: 1, content: "First" }],
    });
    mocks.embed.mockResolvedValue([[1]]);
    mocks.complete.mockResolvedValue({ choices: [{ message: { content: "Answer [2]." } }] });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await POST(request(JSON.stringify({ question: "Question?" })));
      expect(response.status).toBe(500);
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});

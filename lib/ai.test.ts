import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  constructor: vi.fn(),
}));

vi.mock("openai", () => ({
  default: class {
    embeddings = { create: mocks.create };

    constructor(options: { apiKey: string }) {
      mocks.constructor(options);
    }
  },
}));

import { ai, embed, vector } from "./ai";

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("OPENAI_API_KEY", "test-key");
});

afterEach(() => vi.unstubAllEnvs());

describe("ai", () => {
  test("requires an API key before creating a client", () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(() => ai()).toThrow("OPENAI_API_KEY is not configured.");
    expect(mocks.constructor).not.toHaveBeenCalled();
  });

  test("constructs the client with the configured API key", () => {
    ai();
    expect(mocks.constructor).toHaveBeenCalledWith({ apiKey: "test-key" });
  });
});

describe("embed", () => {
  test("returns embeddings in input order even if the provider returns them out of order", async () => {
    mocks.create.mockResolvedValue({ data: [
      { index: 1, embedding: [2, 3] },
      { index: 0, embedding: [1, 2] },
    ] });
    await expect(embed(["first", "second"])).resolves.toEqual([[1, 2], [2, 3]]);
    expect(mocks.create).toHaveBeenCalledWith({
      model: "text-embedding-3-small",
      input: ["first", "second"],
    });
  });

  test("propagates provider failures", async () => {
    mocks.create.mockRejectedValue(new Error("provider unavailable"));
    await expect(embed(["text"])).rejects.toThrow("provider unavailable");
  });
});

describe("vector", () => {
  test("serializes a valid 1536-dimensional embedding", () => {
    const values = Array.from({ length: 1536 }, (_, index) => index / 10);
    expect(vector(values)).toBe(`[${values.join(",")}]`);
  });

  test.each([
    ["too few dimensions", Array(1535).fill(0)],
    ["too many dimensions", Array(1537).fill(0)],
    ["NaN", [NaN, ...Array(1535).fill(0)]],
    ["positive infinity", [Infinity, ...Array(1535).fill(0)]],
    ["negative infinity", [-Infinity, ...Array(1535).fill(0)]],
  ])("rejects embeddings with %s", (_description, values: number[]) => {
    expect(() => vector(values)).toThrow("Invalid embedding returned by the AI provider.");
  });
});

import { describe, expect, test } from "vitest";
import { chunkPages } from "./text";

describe("chunkPages", () => {
  test("chunks preserve page numbers, overlap and text", () => {
    expect(chunkPages([
      { page: 1, text: "abcdefghij" },
      { page: 2, text: "  hello \n world  " },
    ], 6, 2)).toEqual([
      { page: 1, text: "abcdef" },
      { page: 1, text: "efghij" },
      { page: 2, text: "hello" },
      { page: 2, text: "o worl" },
      { page: 2, text: "rld" },
    ]);
  });

  test("empty pages produce no chunks and invalid settings fail", () => {
    expect(chunkPages([{ page: 3, text: " \n " }])).toEqual([]);
    expect(() => chunkPages([], 4, 4)).toThrow(/Invalid/);
    expect(() => chunkPages([], 0, 0)).toThrow(/Invalid/);
  });

  test("handles exact chunk boundaries and zero overlap", () => {
    expect(chunkPages([{ page: 7, text: "abcdefgh" }], 4, 0)).toEqual([
      { page: 7, text: "abcd" },
      { page: 7, text: "efgh" },
    ]);
  });

  test.each([
    [4, -1],
    [4, 5],
    [1.5, 0],
    [4, 0.5],
  ])("rejects invalid size %s or overlap %s", (size, overlap) => {
    expect(() => chunkPages([], size, overlap)).toThrow("Invalid chunk size or overlap.");
  });
});

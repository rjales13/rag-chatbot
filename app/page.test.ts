import { describe, expect, test, vi } from "vitest";

const redirect = vi.hoisted(() => vi.fn((): never => { throw new Error("redirect"); }));
vi.mock("next/navigation", () => ({ redirect }));

import Home from "./page";

describe("Home", () => {
  test("redirects to chat", () => {
    expect(() => Home()).toThrow("redirect");
    expect(redirect).toHaveBeenCalledWith("/chat");
  });
});

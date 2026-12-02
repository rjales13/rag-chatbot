import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ constructor: vi.fn() }));
vi.mock("pg", () => ({
  Pool: class {
    constructor(options: { connectionString: string; max: number }) {
      mocks.constructor(options);
    }
  },
}));

import { db } from "./db";

const globalForDb = globalThis as typeof globalThis & { pdfPool?: Pool };
let originalPool: Pool | undefined;

beforeEach(() => {
  originalPool = globalForDb.pdfPool;
  delete globalForDb.pdfPool;
  vi.clearAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/test");
});

afterEach(() => {
  if (originalPool === undefined) delete globalForDb.pdfPool;
  else globalForDb.pdfPool = originalPool;
  vi.unstubAllEnvs();
});

describe("db", () => {
  test("requires a database URL", () => {
    vi.stubEnv("DATABASE_URL", "");
    expect(() => db()).toThrow("DATABASE_URL is not configured.");
    expect(mocks.constructor).not.toHaveBeenCalled();
  });

  test("creates a pool once and reuses it", () => {
    const pool = db();
    expect(db()).toBe(pool);
    expect(mocks.constructor).toHaveBeenCalledOnce();
    expect(mocks.constructor).toHaveBeenCalledWith({
      connectionString: "postgresql://localhost/test",
      max: 5,
    });
  });

  test("still requires a database URL when a pool already exists", () => {
    db();
    vi.stubEnv("DATABASE_URL", "");
    expect(() => db()).toThrow("DATABASE_URL is not configured.");
    expect(mocks.constructor).toHaveBeenCalledOnce();
  });
});

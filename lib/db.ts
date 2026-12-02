import { Pool } from "pg";

const globalForDb = globalThis as typeof globalThis & { pdfPool?: Pool };

export function db(): Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured.");
  if (!globalForDb.pdfPool) {
    globalForDb.pdfPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
  }
  return globalForDb.pdfPool;
}

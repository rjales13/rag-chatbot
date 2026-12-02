import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { embed, vector } from "@/lib/ai";
import { extractPdf } from "@/lib/pdf";

export async function GET() {
  await connection();
  try {
    const result = await db().query(
      "SELECT id, filename, status, page_count, error, created_at FROM documents ORDER BY created_at DESC",
    );
    return Response.json({ documents: result.rows });
  } catch (error) {
    console.error("Could not list documents:", error);
    return Response.json({ error: "Could not load documents. Check the server configuration." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let id: string | undefined;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".pdf")) {
      return Response.json({ error: "Choose a PDF file." }, { status: 400 });
    }
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      return Response.json({ error: "PDF must be between 1 byte and 10 MB." }, { status: 400 });
    }
    const data = Buffer.from(await file.arrayBuffer());
    if (data.subarray(0, 5).toString() !== "%PDF-") {
      return Response.json({ error: "This file is not a valid PDF." }, { status: 400 });
    }
    id = randomUUID();
    await db().query(
      "INSERT INTO documents (id, filename, content, status) VALUES ($1, $2, $3, 'processing')",
      [id, file.name.slice(0, 255), data],
    );

    let parsed;
    try {
      parsed = await extractPdf(new Uint8Array(data));
    } catch (error) {
      console.error("Could not extract PDF:", error);
      const message = error instanceof Error && (
        error.message.startsWith("PDFs must") ||
        error.message.startsWith("No text found") ||
        error.message.startsWith("PDF contains")
      ) ? error.message : "Could not read this PDF. It may be damaged or password-protected.";
      await db().query("UPDATE documents SET status = 'failed', error = $2 WHERE id = $1", [id, message]);
      return Response.json({ error: message }, { status: 422 });
    }

    const embeddings: number[][] = [];
    for (let i = 0; i < parsed.chunks.length; i += 50) {
      embeddings.push(...await embed(parsed.chunks.slice(i, i + 50).map((chunk) => chunk.text)));
    }
    if (embeddings.length !== parsed.chunks.length) throw new Error("Embedding count did not match chunk count.");
    const client = await db().connect();
    try {
      await client.query("BEGIN");
      for (let i = 0; i < parsed.chunks.length; i++) {
        const chunk = parsed.chunks[i];
        await client.query(
          "INSERT INTO document_chunks (document_id, page_number, content, embedding) VALUES ($1, $2, $3, $4::vector)",
          [id, chunk.page, chunk.text, vector(embeddings[i])],
        );
      }
      await client.query("UPDATE documents SET status = 'ready', page_count = $2 WHERE id = $1", [id, parsed.pages]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    console.error("Could not process document:", error);
    if (id) {
      try {
        await db().query(
          "UPDATE documents SET status = 'failed', error = $2 WHERE id = $1 AND status = 'processing'",
          [id, "Processing failed. Check the server logs and try uploading again."],
        );
      } catch (updateError) {
        console.error("Could not update document status:", updateError);
      }
    }
    return Response.json({ error: "Could not process the PDF. Check the server configuration and logs." }, { status: 500 });
  }
}

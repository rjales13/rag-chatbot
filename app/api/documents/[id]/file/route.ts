import { db } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "Invalid document ID." }, { status: 400 });
  }
  try {
    const result = await db().query<{ content: Buffer }>("SELECT content FROM documents WHERE id = $1 AND status = 'ready'", [id]);
    if (!result.rows.length) return Response.json({ error: "Document not found." }, { status: 404 });
    return new Response(new Uint8Array(result.rows[0].content), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    console.error("Could not load PDF:", error);
    return Response.json({ error: "Could not load PDF." }, { status: 500 });
  }
}

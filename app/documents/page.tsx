"use client";

import { useCallback, useEffect, useState } from "react";

type Document = {
  id: string;
  filename: string;
  status: "processing" | "ready" | "failed";
  page_count: number | null;
  error: string | null;
  created_at: string;
};

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");

  const loadDocuments = useCallback(async () => {
    try {
      const response = await fetch("/api/documents", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setDocuments(data.documents);
      setListError("");
    } catch (error) {
      setListError(error instanceof Error ? error.message : "Could not load documents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadDocuments(); }, 0);
    const interval = window.setInterval(() => { void loadDocuments(); }, 5000);
    return () => { window.clearTimeout(timer); window.clearInterval(interval); };
  }, [loadDocuments]);

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    setUploading(true);
    setError("");
    const form = event.currentTarget;
    try {
      const data = new FormData();
      data.append("file", file);
      const response = await fetch("/api/documents", { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setFile(null);
      form.reset();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
      void loadDocuments();
    }
  }

  return (
    <>
      <div className="eyebrow">Your knowledge base</div>
      <h1>Documents</h1>
      <p className="subtitle">Upload a PDF and turn it into a source for your conversations.</p>
      <form className="card upload-card" onSubmit={upload}>
        <div className="upload-area">
          <h2>Add a document</h2>
          <p>Text-based PDFs up to 10 MB and 150 pages.<br />Scanned documents are not supported yet.</p>
          <input aria-label="Choose a PDF" type="file" accept=".pdf,application/pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} required />
          <button className="primary" type="submit" disabled={!file || uploading}>{uploading ? "Processing PDF..." : "Upload PDF"}</button>
        </div>
      </form>
      {error && <div className="error" role="alert">{error}</div>}
      {listError && <div className="error" role="alert">{listError}</div>}
      <div className="section-head"><h2>Your documents</h2><span className="muted">{documents.length} total</span></div>
      <div className="card">
        {loading ? <div className="empty">Loading documents...</div> : documents.length === 0 ? (
          <div className="empty">No documents yet. Upload a PDF to get started.</div>
        ) : (
          <ul className="document-list">
            {documents.map((document) => (
              <li className="document" key={document.id}>
                <div>
                  <div className="document-name">{document.filename}</div>
                  <div className="document-meta">
                    {document.page_count !== null && `${document.page_count} pages · `}
                    {new Date(document.created_at).toLocaleDateString()}
                    {document.error && ` · ${document.error}`}
                  </div>
                </div>
                <span className={`badge ${document.status}`}>{document.status === "ready" ? "Ready" : document.status === "failed" ? "Failed" : "Processing"}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

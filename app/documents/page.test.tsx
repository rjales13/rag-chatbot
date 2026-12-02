// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import DocumentsPage from "./page";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("DocumentsPage", () => {
  test("shows loading followed by an empty document list", async () => {
    let respond!: (response: Response) => void;
    const fetchMock = vi.fn<typeof fetch>().mockReturnValue(new Promise((resolve) => { respond = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    render(<DocumentsPage />);
    expect(screen.getByText("Loading documents...")).toBeDefined();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/documents", { cache: "no-store" }));
    respond(Response.json({ documents: [] }));
    expect(await screen.findByText("No documents yet. Upload a PDF to get started.")).toBeDefined();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Upload PDF" }).disabled).toBe(true);
  });

  test("renders the document statuses and errors", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(Response.json({ documents: [
      { id: "1", filename: "ready.pdf", status: "ready", page_count: 2, error: null, created_at: "2026-01-01T00:00:00Z" },
      { id: "2", filename: "waiting.pdf", status: "processing", page_count: null, error: null, created_at: "2026-01-01T00:00:00Z" },
      { id: "3", filename: "failed.pdf", status: "failed", page_count: null, error: "No text found", created_at: "2026-01-01T00:00:00Z" },
    ] })));
    render(<DocumentsPage />);
    expect(await screen.findByText("ready.pdf")).toBeDefined();
    expect(screen.getByText("3 total")).toBeDefined();
    expect(screen.getByText("Ready", { exact: true })).toBeDefined();
    expect(screen.getByText("Processing", { exact: true })).toBeDefined();
    expect(screen.getByText("Failed", { exact: true })).toBeDefined();
    expect(screen.getByText(/No text found/)).toBeDefined();
  });

  test("uploads the selected PDF and refreshes the list", async () => {
    let respond!: (response: Response) => void;
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ documents: [] }))
      .mockReturnValueOnce(new Promise((resolve) => { respond = resolve; }))
      .mockResolvedValueOnce(Response.json({ documents: [
        { id: "1", filename: "example.pdf", status: "ready", page_count: 1, error: null, created_at: "2026-01-01T00:00:00Z" },
      ] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<DocumentsPage />);
    await screen.findByText("No documents yet. Upload a PDF to get started.");
    const file = new File(["%PDF-example"], "example.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Choose a PDF"), { target: { files: [file] } });
    const form = screen.getByRole("button", { name: "Upload PDF" }).closest("form");
    if (!form) throw new Error("Upload form not found");
    fireEvent.submit(form);
    const [, options] = fetchMock.mock.calls[1];
    expect(options?.method).toBe("POST");
    expect(options?.body).toBeInstanceOf(FormData);
    if (!(options?.body instanceof FormData)) throw new Error("Expected FormData");
    expect(options.body.get("file")).toBe(file);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Processing PDF..." }).disabled).toBe(true);
    respond(Response.json({ id: "1" }, { status: 201 }));
    expect(await screen.findByText("example.pdf")).toBeDefined();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Upload PDF" }).disabled).toBe(true);
  });

  test("shows list and upload failures and allows retry", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ error: "Could not load documents." }, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ error: "Could not read PDF." }, { status: 422 }))
      .mockResolvedValueOnce(Response.json({ error: "Could not load documents." }, { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<DocumentsPage />);
    expect((await screen.findByRole("alert")).textContent).toBe("Could not load documents.");
    fireEvent.change(screen.getByLabelText("Choose a PDF"), {
      target: { files: [new File(["broken"], "broken.pdf", { type: "application/pdf" })] },
    });
    const form = screen.getByRole("button", { name: "Upload PDF" }).closest("form");
    if (!form) throw new Error("Upload form not found");
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getAllByRole("alert").map((alert) => alert.textContent))
      .toContain("Could not read PDF."));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Upload PDF" }).disabled).toBe(false);
  });
});

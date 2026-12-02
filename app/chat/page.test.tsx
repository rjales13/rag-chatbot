// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import ChatPage from "./page";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ChatPage", () => {
  test("shows the welcome state and disables empty questions", () => {
    render(<ChatPage />);
    expect(screen.getByRole("heading", { name: "What would you like to know?" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Upload a PDF" }).getAttribute("href")).toBe("/documents");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Your question"), { target: { value: "  " } });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled).toBe(true);
  });

  test("sends a trimmed question and displays the answer and citation", async () => {
    let respond!: (response: Response) => void;
    const fetchMock = vi.fn<typeof fetch>().mockReturnValue(new Promise((resolve) => { respond = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ChatPage />);
    fireEvent.change(screen.getByLabelText("Your question"), { target: { value: "  What is this?  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(fetchMock).toHaveBeenCalledWith("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "What is this?" }),
    });
    expect(screen.getByText("Searching your documents...")).toBeDefined();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Thinking..." }).disabled).toBe(true);
    respond(Response.json({
      answer: "The answer [1].",
      sources: [{ number: 1, documentId: "doc-1", filename: "example.pdf", page: 2 }],
    }));

    expect(await screen.findByText("The answer [1].")).toBeDefined();
    expect(screen.getByRole("link", { name: /\[1\] example\.pdf, page 2/ }).getAttribute("href"))
      .toBe("/api/documents/doc-1/file#page=2");
    expect(screen.getByLabelText<HTMLTextAreaElement>("Your question").value).toBe("");
  });

  test("reports an error and restores the question for retry", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ error: "Upload a PDF first." }, { status: 409 }),
    ));
    render(<ChatPage />);
    fireEvent.change(screen.getByLabelText("Your question"), { target: { value: "Question?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Upload a PDF first.");
    await waitFor(() => expect(screen.getByLabelText<HTMLTextAreaElement>("Your question").value).toBe("Question?"));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled).toBe(false);
  });
});

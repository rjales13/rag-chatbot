import { expect, test } from "@playwright/test";

test("navigates from the home page to documents", async ({ page }) => {
  await page.route("**/api/documents", async (route) => {
    await route.fulfill({ json: { documents: [] } });
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByRole("heading", { name: "Chat with your PDFs" })).toBeVisible();
  await page.getByRole("navigation").getByRole("link", { name: "Documents" }).click();
  await expect(page.getByRole("heading", { name: "Documents", exact: true })).toBeVisible();
  await expect(page.getByText("No documents yet. Upload a PDF to get started.")).toBeVisible();
});

test("uploads a PDF and refreshes the documents list", async ({ page }) => {
  let uploaded = false;
  await page.route("**/api/documents", async (route) => {
    if (route.request().method() === "POST") {
      uploaded = true;
      await route.fulfill({ status: 201, json: { id: "doc-1" } });
    } else {
      await route.fulfill({ json: { documents: uploaded ? [{
        id: "doc-1", filename: "example.pdf", status: "ready", page_count: 2,
        error: null, created_at: "2026-01-01T00:00:00Z",
      }] : [] } });
    }
  });
  await page.goto("/documents");
  await page.getByLabel("Choose a PDF").setInputFiles({
    name: "example.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-example"),
  });
  await page.getByRole("button", { name: "Upload PDF" }).click();
  await expect(page.getByText("example.pdf")).toBeVisible();
  await expect(page.getByText("Ready", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload PDF" })).toBeDisabled();
});

test("shows document statuses and errors", async ({ page }) => {
  await page.route("**/api/documents", async (route) => {
    await route.fulfill({ json: { documents: [
      { id: "1", filename: "waiting.pdf", status: "processing", page_count: null, error: null, created_at: "2026-01-01T00:00:00Z" },
      { id: "2", filename: "failed.pdf", status: "failed", page_count: null, error: "No text found", created_at: "2026-01-01T00:00:00Z" },
    ] } });
  });
  await page.goto("/documents");
  await expect(page.getByText("2 total")).toBeVisible();
  await expect(page.getByText("Processing", { exact: true })).toBeVisible();
  await expect(page.getByText("Failed", { exact: true })).toBeVisible();
  await expect(page.getByText(/No text found/)).toBeVisible();
});

test("displays upload and document list errors", async ({ page }) => {
  await page.route("**/api/documents", async (route) => {
    if (route.request().method() === "POST") {
      await route.fulfill({ status: 422, json: { error: "Could not read PDF." } });
    } else {
      await route.fulfill({ status: 500, json: { error: "Could not load documents." } });
    }
  });
  await page.goto("/documents");
  await expect(page.getByRole("alert").filter({ hasText: "Could not load documents." })).toBeVisible();
  await page.getByLabel("Choose a PDF").setInputFiles({
    name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-broken"),
  });
  await page.getByRole("button", { name: "Upload PDF" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Could not read PDF." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload PDF" })).toBeEnabled();
});

test("shows chat answers and links to cited pages", async ({ page }) => {
  await page.route("**/api/chat", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ question: "What is this?" });
    await route.fulfill({ json: {
      answer: "An answer [1].",
      sources: [{ number: 1, documentId: "doc-1", filename: "example.pdf", page: 2 }],
    } });
  });
  await page.goto("/chat");
  await page.getByLabel("Your question").fill("What is this?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("An answer [1].")).toBeVisible();
  await expect(page.getByRole("link", { name: /\[1\] example\.pdf, page 2/ }))
    .toHaveAttribute("href", "/api/documents/doc-1/file#page=2");
});

test("shows chat errors and restores the question for retry", async ({ page }) => {
  await page.route("**/api/chat", async (route) => {
    await route.fulfill({ status: 409, json: { error: "Upload a PDF first." } });
  });
  await page.goto("/chat");
  await page.getByLabel("Your question").fill("Question?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Upload a PDF first." })).toBeVisible();
  await expect(page.getByLabel("Your question")).toHaveValue("Question?");
});

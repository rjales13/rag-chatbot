// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import RootLayout, { metadata } from "./layout";

describe("RootLayout", () => {
  test("renders the page content and navigation", () => {
    const markup = renderToStaticMarkup(
      <RootLayout params={Promise.resolve({})}><h1>Page content</h1></RootLayout>,
    );
    const parsed = new DOMParser().parseFromString(markup, "text/html");
    const container = document.createElement("div");
    container.innerHTML = parsed.body.innerHTML;
    const body = within(container);
    const navigation = within(body.getByRole("navigation", { name: "Main navigation" }));

    expect(parsed.documentElement.lang).toBe("en");
    expect(body.getByRole("main").textContent).toContain("Page content");
    expect(navigation.getByRole("link", { name: "Chat" }).getAttribute("href")).toBe("/chat");
    expect(navigation.getByRole("link", { name: "Documents" }).getAttribute("href")).toBe("/documents");
    expect(metadata.title).toBe("Paperchat");
  });
});

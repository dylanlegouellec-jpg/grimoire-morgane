import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const THEME_CSS = readFileSync(resolve(__dirname, "../theme.css"), "utf8");

describe("page (CSS)", () => {
  it("laisse iOS faire son rebond natif, après la règle générale qui le coupe", () => {
    const off = THEME_CSS.indexOf("html { overscroll-behavior-y: none; }");
    const ios = THEME_CSS.indexOf("@supports (-webkit-touch-callout: none) { html { overscroll-behavior-y: auto; } }");
    expect(off).toBeGreaterThan(-1);
    expect(ios).toBeGreaterThan(off);
  });
});

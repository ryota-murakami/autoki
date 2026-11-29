import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it, vi } from "vitest";

describe("diary folder on disk", () => {
  const roots: string[] = [];
  const cwd = process.cwd();

  afterEach(() => {
    process.chdir(cwd);
    vi.resetModules();
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  it("publishes nothing when a locale folder is missing and the other cannot be read", async () => {
    // Arrange — ja is absent, en is a file so readdir throws
    const root = mkdtempSync(path.join(tmpdir(), "glued-blog-"));
    roots.push(root);
    mkdirSync(path.join(root, "content/blog"), { recursive: true });
    writeFileSync(path.join(root, "content/blog/en"), "not-a-directory");
    process.chdir(root);
    vi.resetModules();

    // Act
    const { recoverGluedPath } = await import("./glued-path");

    // Assert
    assert.equal(recoverGluedPath("/blog/2026-01-02-note)"), null);
    assert.equal(recoverGluedPath("/en/blog/2026-01-02-note)"), null);
  });

  it("skips a non-diary filename and still recovers a real post", async () => {
    // Arrange
    const root = mkdtempSync(path.join(tmpdir(), "glued-blog-"));
    roots.push(root);
    mkdirSync(path.join(root, "content/blog/ja"), { recursive: true });
    mkdirSync(path.join(root, "content/blog/en"), { recursive: true });
    writeFileSync(path.join(root, "content/blog/ja/notes.txt"), "skip");
    writeFileSync(path.join(root, "content/blog/en/2026-01-02-note.md"), "# Note\n");
    process.chdir(root);
    vi.resetModules();

    // Act
    const { recoverGluedPath } = await import("./glued-path");

    // Assert
    assert.equal(recoverGluedPath("/en/blog/2026-01-02-note)"), "/en/blog/2026-01-02-note");
    assert.equal(recoverGluedPath("/blog/notes)"), null);
  });
});

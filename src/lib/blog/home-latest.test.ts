import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { homeBlogTeaserFromPosts, latestHomePost } from "@/lib/blog/home-latest";
import { listPosts } from "@/lib/blog/posts";

describe("home diary teaser data", () => {
  it("returns the newest Japanese post with its public URL", () => {
    // Arrange
    const newest = listPosts("ja")[0];
    assert.ok(newest);

    // Act
    const teaser = latestHomePost("ja");

    // Assert
    assert.ok(teaser);
    assert.equal(teaser.slug, newest.slug);
    assert.equal(teaser.title, newest.title);
    assert.equal(teaser.date, newest.date);
    assert.equal(teaser.description, newest.description);
    assert.deepEqual(teaser.tags, newest.tags);
    assert.equal(teaser.href, `/blog/${newest.slug}`);
  });

  it("returns the newest English post under /en/blog", () => {
    // Arrange
    const newest = listPosts("en")[0];
    assert.ok(newest);

    // Act
    const teaser = latestHomePost("en");

    // Assert
    assert.ok(teaser);
    assert.equal(teaser.slug, newest.slug);
    assert.equal(teaser.href, `/en/blog/${newest.slug}`);
  });

  it("returns null for Korean because that language has no diary", () => {
    // Arrange / Act / Assert
    assert.equal(latestHomePost("ko"), null);
  });

  it("returns null when a language has no published posts", () => {
    // Arrange / Act / Assert
    assert.equal(homeBlogTeaserFromPosts("ja", []), null);
  });
});

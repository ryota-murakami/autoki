/**
 * Diary Markdown: headings, lists, links, emphasis, code, quotes, images.
 *
 * Posts are trusted repo files, but the renderer still escapes text and
 * drops unsafe URLs so a draft cannot inject markup. `.md` and `.mdx` share
 * this parser. JSX in an `.mdx` file is text, not a component.
 */

export type Inline =
  | { type: "text"; value: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "code"; value: string }
  | { type: "link"; href: string; children: Inline[] }
  | { type: "image"; alt: string; src: string };

export type Block =
  | { type: "heading"; level: 2 | 3 | 4; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "quote"; children: Inline[] }
  | { type: "code"; value: string }
  | { type: "rule" };

/**
 * Allow http(s), mailto, in-page hashes, and same-site paths.
 *
 * `javascript:` and protocol-relative URLs stay as text. Called while
 * parsing links and images in {@link parseMarkdown}.
 *
 * @param href - Raw URL from Markdown.
 * @returns Whether the renderer may put it in `href` or `src`.
 * @example
 * ```ts
 * isSafeHref("/create?utm_source=blog");
 * ```
 */
export function isSafeHref(href: string): boolean {
  if (href.length === 0 || /[\s<>"']/.test(href)) return false;
  if (href.startsWith("#")) return true;
  // Protocol-relative (`//evil`) is not a site path.
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:" || url.protocol === "mailto:";
  } catch {
    return false;
  }
}

/**
 * Turn a post body into blocks.
 *
 * The page already prints the frontmatter title as the only `h1`, so a
 * leading `#` is stored as an `h2`. Blank lines separate paragraphs.
 *
 * @param source - Markdown after the frontmatter has been removed.
 * @returns Blocks in source order.
 * @example
 * ```ts
 * parseMarkdown("## 今日\\n\\n本文");
 * ```
 */
export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const rawLine = lines[index];
    // The loop index stays inside the split lines.
    /* v8 ignore next */
    const line = rawLine ?? "";
    // Blank lines separate blocks.
    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (line.startsWith("```")) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length) {
        const rawCode = lines[index];
        // The loop index stays inside the split lines.
        /* v8 ignore next */
        const codeLine = rawCode ?? "";
        if (codeLine.startsWith("```")) break;
        code.push(codeLine);
        index += 1;
      }
      // Skip the closing fence when the author remembered it.
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", value: code.join("\n") });
      continue;
    }

    const heading = /^(#{1,4})\s+(.+?)\s*$/.exec(line);
    if (heading) {
      const marksText = heading[1];
      const title = heading[2];
      // The heading regex always captures the hashes and the title.
      /* v8 ignore next */
      const marks = marksText?.length ?? 2;
      // `#` would be a second h1. Demote it; `##` stays h2.
      const level: 2 | 3 | 4 = marks <= 2 ? 2 : marks === 3 ? 3 : 4;
      /* v8 ignore next */
      const headingText = title ?? "";
      blocks.push({ type: "heading", level, children: parseInlines(headingText) });
      index += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      blocks.push({ type: "rule" });
      index += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length) {
        const rawQuote = lines[index];
        // The loop index stays inside the split lines.
        /* v8 ignore next */
        const quoteLine = rawQuote ?? "";
        if (!/^>\s?/.test(quoteLine)) break;
        quote.push(quoteLine.replace(/^>\s?/, ""));
        index += 1;
      }
      blocks.push({ type: "quote", children: parseInlines(joinLines(quote)) });
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: Inline[][] = [];
      while (index < lines.length) {
        const rawItem = lines[index];
        // The loop index stays inside the split lines.
        /* v8 ignore next */
        const itemLine = rawItem ?? "";
        if (!/^[-*]\s+/.test(itemLine)) break;
        items.push(parseInlines(itemLine.replace(/^[-*]\s+/, "")));
        index += 1;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: Inline[][] = [];
      while (index < lines.length) {
        const rawItem = lines[index];
        // The loop index stays inside the split lines.
        /* v8 ignore next */
        const itemLine = rawItem ?? "";
        if (!/^\d+\.\s+/.test(itemLine)) break;
        items.push(parseInlines(itemLine.replace(/^\d+\.\s+/, "")));
        index += 1;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length) {
      const rawParagraph = lines[index];
      // The loop index stays inside the split lines.
      /* v8 ignore next */
      const paragraphLine = rawParagraph ?? "";
      if (!isParagraphLine(paragraphLine)) break;
      paragraph.push(paragraphLine);
      index += 1;
    }
    blocks.push({ type: "paragraph", children: parseInlines(joinLines(paragraph)) });
  }

  return blocks;
}

/**
 * HTML for RSS `content:encoded`. Text is escaped.
 *
 * {@link renderBlogFeed} calls this. The article page renders the same
 * blocks as React nodes instead of this string.
 *
 * @param blocks - Output of {@link parseMarkdown}.
 * @returns An HTML fragment.
 * @example
 * ```ts
 * blocksToHtml(parseMarkdown("こんにちは"));
 * ```
 */
export function blocksToHtml(blocks: Block[]): string {
  return blocks
    .map((block) => {
      if (block.type === "heading") {
        return `<h${block.level}>${inlinesToHtml(block.children)}</h${block.level}>`;
      }
      if (block.type === "paragraph") return `<p>${inlinesToHtml(block.children)}</p>`;
      if (block.type === "quote") return `<blockquote><p>${inlinesToHtml(block.children)}</p></blockquote>`;
      if (block.type === "code") return `<pre><code>${escapeXml(block.value)}</code></pre>`;
      if (block.type === "rule") return "<hr/>";
      const tag = block.ordered ? "ol" : "ul";
      const items = block.items.map((item) => `<li>${inlinesToHtml(item)}</li>`).join("");
      return `<${tag}>${items}</${tag}>`;
    })
    .join("");
}

/**
 * Escape text for XML and for the HTML embedded in a feed.
 *
 * @param value - Untrusted text.
 * @returns The same characters with markup delimiters escaped.
 * @example
 * ```ts
 * escapeXml("<script>");
 * ```
 */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isParagraphLine(line: string): boolean {
  if (!line.trim()) return false;
  if (line.startsWith("```")) return false;
  if (/^(#{1,4})\s+/.test(line)) return false;
  if (/^(-{3,}|\*{3,})\s*$/.test(line)) return false;
  if (/^>\s?/.test(line)) return false;
  if (/^[-*]\s+/.test(line)) return false;
  if (/^\d+\.\s+/.test(line)) return false;
  return true;
}

/**
 * Join wrapped lines. English words gain a space; Japanese does not.
 *
 * @param lines - Physical lines of one paragraph.
 * @returns One logical line.
 */
function joinLines(lines: string[]): string {
  let text = "";
  for (let index = 0; index < lines.length; index += 1) {
    const rawJoined = lines[index];
    // The loop index stays inside the lines passed to this function.
    /* v8 ignore next */
    const line = (rawJoined ?? "").trim();
    if (index === 0) {
      text = line;
      continue;
    }
    const prevChar = text[text.length - 1] ?? "";
    const nextChar = line[0] ?? "";
    const latin = /[A-Za-z0-9]/;
    // A wrapped English sentence needs the space the newline removed.
    const gap = latin.test(prevChar) && latin.test(nextChar) ? " " : "";
    text += gap + line;
  }
  return text;
}

/**
 * Inline marks inside one block. Unsafe links are left as characters.
 *
 * @param input - One paragraph, heading, or list item.
 * @returns Inline nodes.
 */
export function parseInlines(input: string): Inline[] {
  const nodes: Inline[] = [];
  let text = "";
  let index = 0;

  const flush = () => {
    if (!text) return;
    nodes.push({ type: "text", value: text });
    text = "";
  };

  while (index < input.length) {
    if (input[index] === "`") {
      const end = input.indexOf("`", index + 1);
      if (end !== -1) {
        flush();
        nodes.push({ type: "code", value: input.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
    }

    if (input.startsWith("**", index) || input.startsWith("__", index)) {
      const marker = input.slice(index, index + 2);
      const end = input.indexOf(marker, index + 2);
      if (end !== -1) {
        flush();
        nodes.push({ type: "strong", children: parseInlines(input.slice(index + 2, end)) });
        index = end + 2;
        continue;
      }
    }

    if (input.startsWith("![", index)) {
      const image = readLink(input, index + 1);
      if (image && isSafeHref(image.href) && !image.href.startsWith("mailto:") && !image.href.startsWith("#")) {
        flush();
        nodes.push({ type: "image", alt: image.label, src: image.href });
        index = image.end;
        continue;
      }
    }

    if (input[index] === "[") {
      const link = readLink(input, index);
      if (link && isSafeHref(link.href)) {
        flush();
        nodes.push({
          type: "link",
          href: link.href,
          children: parseInlines(link.label),
        });
        index = link.end;
        continue;
      }
    }

    const emphasis = matchEmphasis(input, index);
    if (emphasis) {
      flush();
      nodes.push({
        type: "em",
        children: parseInlines(input.slice(index + 1, emphasis.end)),
      });
      index = emphasis.end + 1;
      continue;
    }

    text += input[index];
    index += 1;
  }

  flush();
  return nodes;
}

function readLink(
  input: string,
  start: number,
): { label: string; href: string; end: number } | null {
  // Both callers pass the '[' that opens a link or an image.
  /* v8 ignore next */
  if (input[start] !== "[") return null;
  const close = input.indexOf("]", start + 1);
  if (close === -1 || input[close + 1] !== "(") return null;
  const hrefEnd = input.indexOf(")", close + 2);
  if (hrefEnd === -1) return null;
  return {
    label: input.slice(start + 1, close),
    href: input.slice(close + 2, hrefEnd).trim(),
    end: hrefEnd + 1,
  };
}

function matchEmphasis(input: string, index: number): { end: number } | null {
  const marker = input[index];
  if (marker !== "*" && marker !== "_") return null;
  // `**` is strong, handled before this.
  if (input[index + 1] === marker) return null;
  if (marker === "_" && index > 0) {
    const previous = input[index - 1];
    // index is above 0, so the previous character exists.
    /* v8 ignore next */
    const prevChar = previous ?? "";
    if (/[\p{L}\p{N}]/u.test(prevChar)) return null;
  }
  if (input[index + 1] === undefined || input[index + 1] === " ") return null;

  for (let cursor = index + 1; cursor < input.length; cursor += 1) {
    if (input[cursor] !== marker) continue;
    if (input[cursor - 1] === " ") continue;
    // A doubled marker returns before this scan, so the closer is never the next character.
    /* v8 ignore next */
    if (cursor === index + 1) continue;
    if (marker === "_") {
      const next = input[cursor + 1];
      if (next && /[\p{L}\p{N}]/u.test(next)) continue;
    }
    return { end: cursor };
  }
  return null;
}

function inlinesToHtml(nodes: Inline[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") return escapeXml(node.value);
      if (node.type === "code") return `<code>${escapeXml(node.value)}</code>`;
      if (node.type === "strong") return `<strong>${inlinesToHtml(node.children)}</strong>`;
      if (node.type === "em") return `<em>${inlinesToHtml(node.children)}</em>`;
      if (node.type === "link") {
        return `<a href="${escapeXml(node.href)}">${inlinesToHtml(node.children)}</a>`;
      }
      return `<img alt="${escapeXml(node.alt)}" src="${escapeXml(node.src)}"/>`;
    })
    .join("");
}

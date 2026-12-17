import type { ReactNode } from "react";
import type { Block, Inline } from "@/lib/blog/markdown";

/**
 * Readable body for one diary post.
 *
 * {@link BlogArticleView} passes the blocks from the Markdown file. Text is
 * rendered as React children, so characters like `<` stay text.
 *
 * @param blocks - Parsed Markdown.
 * @example
 * ```tsx
 * <BlogProse blocks={post.blocks} />
 * ```
 */
export function BlogProse({ blocks }: { blocks: Block[] }) {
  return (
    <div className="mt-8 space-y-6 text-[1.0625rem] leading-8 text-slate-800 [overflow-wrap:anywhere] dark:text-slate-200">
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </div>
  );
}

function BlockView({ block }: { block: Block }) {
  if (block.type === "heading") {
    const className =
      block.level === 2
        ? "text-xl font-semibold tracking-tight text-slate-900 dark:text-white"
        : "text-lg font-semibold text-slate-900 dark:text-white";
    if (block.level === 2) {
      return (
        <h2 className={className}>
          <Inlines nodes={block.children} />
        </h2>
      );
    }
    if (block.level === 3) {
      return (
        <h3 className={className}>
          <Inlines nodes={block.children} />
        </h3>
      );
    }
    return (
      <h4 className="text-base font-semibold text-slate-900 dark:text-white">
        <Inlines nodes={block.children} />
      </h4>
    );
  }
  if (block.type === "paragraph") {
    return (
      <p>
        <Inlines nodes={block.children} />
      </p>
    );
  }
  if (block.type === "quote") {
    return (
      <blockquote className="border-l-2 border-emerald-600 pl-4 text-slate-600 dark:text-slate-300">
        <Inlines nodes={block.children} />
      </blockquote>
    );
  }
  if (block.type === "code") {
    return (
      <pre className="overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm leading-6 text-slate-100">
        <code>{block.value}</code>
      </pre>
    );
  }
  if (block.type === "rule") {
    return <hr className="border-slate-200 dark:border-slate-800" />;
  }
  const ListTag = block.ordered ? "ol" : "ul";
  const listClass = block.ordered ? "list-decimal space-y-2 pl-6" : "list-disc space-y-2 pl-6";
  return (
    <ListTag className={listClass}>
      {block.items.map((item, index) => (
        <li key={index}>
          <Inlines nodes={item} />
        </li>
      ))}
    </ListTag>
  );
}

function Inlines({ nodes }: { nodes: Inline[] }) {
  return nodes.map((node, index) => <InlineView key={index} node={node} />);
}

function InlineView({ node }: { node: Inline }): ReactNode {
  if (node.type === "text") return node.value;
  if (node.type === "strong") {
    return (
      <strong className="font-semibold text-slate-900 dark:text-white">
        <Inlines nodes={node.children} />
      </strong>
    );
  }
  if (node.type === "em") {
    return (
      <em>
        <Inlines nodes={node.children} />
      </em>
    );
  }
  if (node.type === "code") {
    return (
      <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.9em] text-slate-800 dark:bg-slate-800 dark:text-slate-100">
        {node.value}
      </code>
    );
  }
  if (node.type === "image") {
    return (
      // Diary images have unknown dimensions. next/image would need a fixed box.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={node.src} alt={node.alt} className="my-2 h-auto max-w-full rounded-lg" />
    );
  }
  const external = node.href.startsWith("http://") || node.href.startsWith("https://");
  return (
    <a
      href={node.href}
      className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 underline decoration-emerald-700/30 dark:decoration-emerald-400/40 underline-offset-2 hover:decoration-emerald-700 dark:hover:decoration-emerald-300"
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      <Inlines nodes={node.children} />
    </a>
  );
}

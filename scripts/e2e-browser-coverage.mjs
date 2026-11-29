import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";
import { TraceMap, eachMapping } from "@jridgewell/trace-mapping";
import { isDiaryContentPath } from "../e2e/coverage.config.mjs";

/**
 * Turn Playwright JS coverage into Istanbul data for `src/`.
 *
 * Turbopack ships the app as a few one-line bundles. Monocart reads those
 * maps as uncovered even when V8 marked the bytes as executed. This walks
 * the mappings, keeps the original lines V8 actually ran, and builds
 * statement and function rows from the TypeScript source.
 *
 * The report script calls this instead of adding the raw browser JSON.
 * Server coverage still comes from `NODE_V8_COVERAGE`.
 *
 * @param browserDir - Directory of per-test coverage JSON files.
 * @param mapIndex - Basename of a `*.map` file to its absolute path.
 * @param root - Repository root. Source paths in the report are relative to it.
 * @returns Istanbul coverage keyed by repo-relative `src/` paths.
 */
export async function browserCoverageToIstanbul(browserDir, mapIndex, root) {
  const coveredLines = new Map();
  let names = [];
  try {
    names = (await readdir(browserDir)).filter((name) => name.endsWith(".json"));
  } catch {
    return {};
  }

  const maps = new Map();
  for (const name of names) {
    const entries = JSON.parse(await readFile(path.join(browserDir, name), "utf8"));
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      const source = typeof entry.source === "string" ? entry.source : "";
      const mapName = sourceMapName(source);
      if (!mapName || !mapIndex.has(mapName)) continue;
      const tracer = await loadMap(maps, mapName, mapIndex);
      if (!tracer) continue;
      const ranges = flattenRanges(entry.functions);
      if (ranges.length === 0) continue;
      const lineStarts = lineStartOffsets(source);
      eachMapping(tracer, (mapping) => {
        if (!mapping.source || mapping.originalLine == null) return;
        const file = normalizeSource(mapping.source);
        if (!file) return;
        const offset = offsetAt(lineStarts, mapping.generatedLine, mapping.generatedColumn);
        // A byte outside every V8 range did not run.
        if (countAt(ranges, offset) <= 0) return;
        let lines = coveredLines.get(file);
        if (!lines) {
          lines = new Set();
          coveredLines.set(file, lines);
        }
        lines.add(mapping.originalLine);
      });
    }
  }

  /** @type {Record<string, object>} */
  const istanbul = {};
  for (const [file, lines] of coveredLines) {
    const absolute = path.join(root, file);
    let text = "";
    try {
      text = await readFile(absolute, "utf8");
    } catch {
      continue;
    }
    const coverage = fileCoverage(file, text, lines);
    if (coverage) istanbul[file] = coverage;
  }
  return istanbul;
}

/**
 * Basename of the `sourceMappingURL` comment.
 *
 * Playwright stores the generated source, not the map. The map file lives
 * under `.next` and its name is not the chunk name.
 *
 * @param source - Generated JavaScript.
 * @returns Map filename, or null when the comment is missing.
 */
function sourceMapName(source) {
  const match = source.match(/sourceMappingURL=([^\s'"]+)/);
  if (!match) return null;
  const filename = match[1].split("/").pop() ?? "";
  return filename.endsWith(".map") ? filename : null;
}

/**
 * Load and cache one source map.
 *
 * The same chunk is covered by many tests. Parsing it once keeps the report
 * on the order of the unique bundles, not the number of tests.
 *
 * @param maps - Cache keyed by map filename.
 * @param mapName - Basename.
 * @param mapIndex - Basename to absolute path.
 * @returns A tracer, or null when the file is not a usable map.
 */
async function loadMap(maps, mapName, mapIndex) {
  if (maps.has(mapName)) return maps.get(mapName);
  try {
    const parsed = JSON.parse(await readFile(mapIndex.get(mapName), "utf8"));
    const tracer = new TraceMap(parsed);
    maps.set(mapName, tracer);
    return tracer;
  } catch {
    maps.set(mapName, null);
    return null;
  }
}

/**
 * Keep a repo-relative app path.
 *
 * Turbopack prefixes sources with `turbopack:///[project]/`. The report uses
 * the `src/` suffix so client and server rows share one file.
 *
 * @param filePath - Source map path.
 * @returns `src/...` or null when the mapping is a dependency.
 */
function normalizeSource(filePath) {
  const value = String(filePath).replaceAll("\\", "/");
  // A mapping into a diary file is the article, not the renderer.
  if (isDiaryContentPath(value)) return null;
  const match = value.match(/src\/(?:app|components|lib)\/[^"'?\s}]+?\.(?:tsx?|jsx?|mjs|cjs)/);
  return match ? match[0] : null;
}

/**
 * Byte offset of the start of each generated line.
 *
 * @param source - Generated JavaScript.
 * @returns Offsets. Index 0 is line 1.
 */
function lineStartOffsets(source) {
  const starts = [0];
  for (let index = 0; index < source.length; index += 1) {
    if (source.charCodeAt(index) === 10) starts.push(index + 1);
  }
  return starts;
}

/**
 * Byte offset of a 1-based line and 0-based column.
 *
 * @param starts - From {@link lineStartOffsets}.
 * @param line - Generated line.
 * @param column - Generated column.
 * @returns Offset, or 0 when the line is outside the source.
 */
function offsetAt(starts, line, column) {
  const start = starts[line - 1];
  if (start == null) return 0;
  return start + column;
}

/**
 * All V8 ranges in one script, outer ranges first.
 *
 * The innermost range decides the count. Sorting by start, then by longer
 * spans, lets a single forward scan keep the last containing range.
 *
 * @param functions - Playwright coverage functions.
 * @returns Ranges with `startOffset`, `endOffset`, and `count`.
 */
function flattenRanges(functions) {
  if (!Array.isArray(functions)) return [];
  const ranges = [];
  for (const item of functions) {
    if (!Array.isArray(item?.ranges)) continue;
    for (const range of item.ranges) {
      if (typeof range.startOffset !== "number" || typeof range.endOffset !== "number") continue;
      ranges.push(range);
    }
  }
  ranges.sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);
  return ranges;
}

/**
 * Count of the innermost range that contains `offset`.
 *
 * @param ranges - Sorted by {@link flattenRanges}.
 * @param offset - Byte offset in the generated source.
 * @returns Execution count. Zero when no range contains the offset.
 */
function countAt(ranges, offset) {
  let count = 0;
  for (const range of ranges) {
    if (range.startOffset > offset) break;
    if (offset < range.endOffset) count = range.count;
  }
  return count;
}

const STATEMENT_KINDS = new Set([
  ts.SyntaxKind.ImportDeclaration,
  ts.SyntaxKind.ExpressionStatement,
  ts.SyntaxKind.VariableStatement,
  ts.SyntaxKind.ReturnStatement,
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ThrowStatement,
  ts.SyntaxKind.BreakStatement,
  ts.SyntaxKind.ContinueStatement,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.SwitchStatement,
  ts.SyntaxKind.TryStatement,
  ts.SyntaxKind.DebuggerStatement,
]);

/**
 * Build one Istanbul file from the lines V8 executed.
 *
 * Statements and functions come from the TypeScript AST so a line the bundle
 * never mapped stays uncovered. Branches stay empty: a minified map does not
 * say which side of a condition ran, and inventing that would hide gaps.
 * Server `NODE_V8_COVERAGE` still supplies real branch rows.
 *
 * @param file - Repo-relative path.
 * @param text - Original source.
 * @param covered - 1-based lines that V8 executed.
 * @returns Istanbul file coverage, or null when the file has no statements.
 */
function fileCoverage(file, text, covered) {
  const sourceFile = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const statementMap = {};
  const statementCounts = {};
  const fnMap = {};
  const fnCounts = {};
  let statementId = 0;
  let functionId = 0;

  /**
   * @param start - Start position.
   * @param end - End position.
   * @returns Whether any executed line falls in the span.
   */
  function spanHit(start, end) {
    const startLine = sourceFile.getLineAndCharacterOfPosition(start).line + 1;
    const endLine = sourceFile.getLineAndCharacterOfPosition(end).line + 1;
    for (let line = startLine; line <= endLine; line += 1) {
      if (covered.has(line)) return true;
    }
    return false;
  }

  /**
   * @param node - Statement or function.
   */
  function visit(node) {
    if (STATEMENT_KINDS.has(node.kind)) {
      const id = String(statementId);
      statementId += 1;
      statementMap[id] = location(sourceFile, node.getStart(sourceFile), node.end);
      statementCounts[id] = spanHit(node.getStart(sourceFile), node.end) ? 1 : 0;
    }
    if (isFunction(node) && node.body) {
      const id = String(functionId);
      functionId += 1;
      fnMap[id] = {
        name: functionName(node),
        decl: location(sourceFile, node.getStart(sourceFile), node.body.getStart(sourceFile)),
        loc: location(sourceFile, node.getStart(sourceFile), node.end),
      };
      fnCounts[id] = spanHit(node.getStart(sourceFile), node.end) ? 1 : 0;
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  if (statementId === 0 && functionId === 0) return null;
  return {
    path: file,
    statementMap,
    s: statementCounts,
    branchMap: {},
    b: {},
    fnMap,
    f: fnCounts,
  };
}

/**
 * @param node - AST node.
 * @returns Whether the node is a function with a body we can mark.
 */
function isFunction(node) {
  return (
    node.kind === ts.SyntaxKind.FunctionDeclaration ||
    node.kind === ts.SyntaxKind.FunctionExpression ||
    node.kind === ts.SyntaxKind.ArrowFunction ||
    node.kind === ts.SyntaxKind.MethodDeclaration ||
    node.kind === ts.SyntaxKind.Constructor ||
    node.kind === ts.SyntaxKind.GetAccessor ||
    node.kind === ts.SyntaxKind.SetAccessor
  );
}

/**
 * @param node - Function-like node.
 * @returns A display name. Anonymous arrows stay `(anonymous)`.
 */
function functionName(node) {
  if (node.name && ts.isIdentifier(node.name)) return node.name.text;
  return "(anonymous)";
}

/**
 * Istanbul location from two offsets.
 *
 * @param sourceFile - Parsed file.
 * @param start - Start offset.
 * @param end - End offset.
 * @returns Start and end line/column. Columns are 0-based.
 */
function location(sourceFile, start, end) {
  const startPos = sourceFile.getLineAndCharacterOfPosition(start);
  const endPos = sourceFile.getLineAndCharacterOfPosition(Math.max(start, end - 1));
  return {
    start: { line: startPos.line + 1, column: startPos.character },
    end: { line: endPos.line + 1, column: endPos.character + 1 },
  };
}

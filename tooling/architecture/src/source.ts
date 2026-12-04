/**
 * Minimal source scanning for architecture rules. Not a full parser: it separates
 * code, string literals and comments well enough to read import specifiers and
 * spot forbidden constructs without being fooled by comments or strings.
 */

export interface Comment {
  readonly text: string;
  readonly index: number;
}

export interface ScannedSource {
  /** Source with comments blanked out (string contents kept). */
  readonly withoutComments: string;
  /** Source with comments and string/template contents blanked out. */
  readonly codeOnly: string;
  readonly comments: readonly Comment[];
}

/** Replaces every non-newline character with a space, so indices and line numbers are kept. */
function blank(text: string): string {
  return text.replace(/[^\n]/g, " ");
}

/**
 * A `/` starts a regular expression (not a division) when the previous significant
 * token cannot end an expression: an operator, an opening bracket, or a keyword.
 */
function startsRegexLiteral(codeBefore: string): boolean {
  const trimmed = codeBefore.trimEnd();
  if (trimmed === "") return true;
  const last = trimmed.at(-1) ?? "";
  if ("(,=:[!&|?{};+-*%<>~^".includes(last)) return true;
  return /\b(?:return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/.test(
    trimmed,
  );
}

export function scanSource(source: string): ScannedSource {
  let withoutComments = "";
  let codeOnly = "";
  const comments: Comment[] = [];
  let index = 0;

  while (index < source.length) {
    const char = source.charAt(index);
    const next = source.charAt(index + 1);

    if (char === "/" && next === "/") {
      const end = source.indexOf("\n", index);
      const stop = end === -1 ? source.length : end;
      const text = source.slice(index, stop);
      comments.push({ text, index });
      withoutComments += blank(text);
      codeOnly += blank(text);
      index = stop;
      continue;
    }

    if (char === "/" && next === "*") {
      const end = source.indexOf("*/", index + 2);
      const stop = end === -1 ? source.length : end + 2;
      const text = source.slice(index, stop);
      comments.push({ text, index });
      withoutComments += blank(text);
      codeOnly += blank(text);
      index = stop;
      continue;
    }

    if (char === "/" && startsRegexLiteral(codeOnly)) {
      let cursor = index + 1;
      let inClass = false;
      while (cursor < source.length && source[cursor] !== "\n") {
        const current = source[cursor];
        if (current === "\\") cursor += 1;
        else if (current === "[") inClass = true;
        else if (current === "]") inClass = false;
        else if (current === "/" && !inClass) break;
        cursor += 1;
      }
      const stop = Math.min(cursor + 1, source.length);
      const text = source.slice(index, stop);
      withoutComments += text;
      codeOnly += "/" + blank(text.slice(1, -1)) + (text.length > 1 ? "/" : "");
      index = stop;
      continue;
    }

    if (char === '"' || char === "'" || char === "`") {
      let cursor = index + 1;
      while (cursor < source.length && source[cursor] !== char) {
        if (source[cursor] === "\\") cursor += 1;
        cursor += 1;
      }
      const stop = Math.min(cursor + 1, source.length);
      const text = source.slice(index, stop);
      withoutComments += text;
      codeOnly += char + blank(text.slice(1, -1)) + (text.length > 1 ? char : "");
      index = stop;
      continue;
    }

    withoutComments += char;
    codeOnly += char;
    index += 1;
  }

  return { withoutComments, codeOnly, comments };
}

export function lineAt(source: string, index: number): number {
  let line = 1;
  for (let cursor = 0; cursor < index && cursor < source.length; cursor += 1) {
    if (source[cursor] === "\n") line += 1;
  }
  return line;
}

export interface ImportReference {
  readonly specifier: string;
  readonly line: number;
}

const IMPORT_PATTERNS = [
  // import x from "a"; import { a, b } from "a"; export { x } from "a"; export * from "a"
  /\b(?:import|export)\s+(?:type\s+)?[^;'"`]*?\bfrom\s*(["'])([^"']+)\1/g,
  // import "a"; (side-effect imports)
  /\bimport\s*(["'])([^"']+)\1/g,
  // import("a"), require("a")
  /\b(?:import|require)\s*\(\s*(["'])([^"']+)\1\s*\)/g,
];

export function findImports(source: string): ImportReference[] {
  const { withoutComments, codeOnly } = scanSource(source);
  const found = new Map<number, ImportReference>();
  for (const pattern of IMPORT_PATTERNS) {
    for (const match of withoutComments.matchAll(pattern)) {
      const specifier = match[2];
      if (specifier === undefined) continue;
      // The keyword must be real code: inside a string literal it is blanked in `codeOnly`.
      if (codeOnly.charAt(match.index) !== withoutComments.charAt(match.index)) continue;
      const position = match.index + match[0].lastIndexOf(specifier);
      found.set(position, { specifier, line: lineAt(source, position) });
    }
  }
  return [...found.entries()].sort(([a], [b]) => a - b).map(([, reference]) => reference);
}

/** True when the file starts with a `"use client"` directive (after comments/whitespace). */
export function hasUseClientDirective(source: string): boolean {
  const { withoutComments } = scanSource(source);
  return /^\s*(["'])use client\1/.test(withoutComments);
}

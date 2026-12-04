import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { MIGRATION_GLOBS, PUBLIC_ENV_SCAN_FILES } from "./config";
import { matchesGlob } from "./paths";
import { isCodeFile, type SourceFile } from "./rules";

/** Directories never scanned: dependencies, build output, generated code, reports. */
const IGNORED_DIRECTORIES = new Set([
  ".git",
  ".next",
  ".turbo",
  "node_modules",
  "dist",
  "build",
  "coverage",
  "generated",
  "reports",
  "test-results",
  "playwright-report",
  "blob-report",
  "_",
]);

export function collectSourceFiles(repositoryRoot: string): SourceFile[] {
  const files: SourceFile[] = [];

  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      const relative = path.relative(repositoryRoot, absolute).split(path.sep).join("/");
      if (entry.isDirectory()) {
        if (!IGNORED_DIRECTORIES.has(entry.name)) walk(absolute);
        continue;
      }
      if (!entry.isFile()) continue;
      const wanted =
        isCodeFile(relative) ||
        [...PUBLIC_ENV_SCAN_FILES, ...MIGRATION_GLOBS].some((glob) => matchesGlob(relative, glob));
      if (wanted) files.push({ path: relative, content: readFileSync(absolute, "utf8") });
    }
  };

  walk(repositoryRoot);
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

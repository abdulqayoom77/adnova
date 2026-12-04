import path from "node:path";
import { fileURLToPath } from "node:url";

import { collectSourceFiles } from "./files";
import { checkFile, RULES, type Violation } from "./rules";

/**
 * `pnpm check:architecture` — validates module boundaries, layering, client/server
 * separation, configuration access and suppression hygiene across the repository.
 * Exits non-zero on any violation. Rules: docs/architecture/module-rules.md.
 */

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const inGitHubActions = process.env.GITHUB_ACTIONS === "true";

const files = collectSourceFiles(repositoryRoot);
const violations: Violation[] = files.flatMap((file) => checkFile(file));

for (const violation of violations) {
  if (inGitHubActions) {
    // Workflow command: annotates the pull request diff. Escape per GitHub's rules.
    const message = violation.message
      .replace(/%/g, "%25")
      .replace(/\r/g, "%0D")
      .replace(/\n/g, "%0A");
    console.info(
      `::error file=${violation.path},line=${String(violation.line)},title=${violation.rule}::${message}`,
    );
  } else {
    console.error(
      `✖ ${violation.path}:${String(violation.line)}  [${violation.rule}]  ${violation.message}`,
    );
  }
}

const ruleCount = Object.keys(RULES).length;
if (violations.length > 0) {
  console.error(
    `\nArchitecture check failed: ${String(violations.length)} violation(s) in ${String(files.length)} files ` +
      `(${String(ruleCount)} rules). See docs/architecture/module-rules.md.`,
  );
  process.exitCode = 1;
} else {
  console.info(
    `✔ Architecture check passed: ${String(files.length)} files, ${String(ruleCount)} rules.`,
  );
}

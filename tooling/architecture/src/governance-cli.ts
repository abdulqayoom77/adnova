import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  checkPullRequest,
  DEPENDABOT_LOGIN,
  parseNameStatus,
  type GovernanceReport,
} from "./governance";

/**
 * `pnpm check:pr` — pull request governance (risk classification, migration immutability,
 * component tests, high-risk test requirements, branch naming).
 *
 * In CI (pull_request) the workflow provides, through env (never interpolated into scripts):
 *   BASE_SHA, HEAD_REF, PR_BODY, PR_AUTHOR.
 * Locally it compares the current branch with origin/main and skips the PR-description checks.
 * Rationale: docs/ci-cd/pull-request-governance.md.
 */

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const inGitHubActions = process.env.GITHUB_ACTIONS === "true";

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: repositoryRoot, encoding: "utf8" });
}

const base = process.env.BASE_SHA ?? "origin/main";
const headRef = process.env.HEAD_REF ?? git("rev-parse", "--abbrev-ref", "HEAD").trim();
// Dependabot cannot fill in the PR template; its updates are still fully tested by CI.
const isDependabot = process.env.PR_AUTHOR === DEPENDABOT_LOGIN;
const body = inGitHubActions && !isDependabot ? (process.env.PR_BODY ?? "") : undefined;

// Three-dot diff: only what this branch changed since it left the base.
const files = parseNameStatus(git("diff", "--name-status", "-M", `${base}...HEAD`));

const report: GovernanceReport = checkPullRequest({
  files,
  headRef,
  body,
  readFile: (filePath) => {
    const absolute = path.join(repositoryRoot, filePath);
    return existsSync(absolute) ? readFileSync(absolute, "utf8") : undefined;
  },
});

const summary = [
  `### Pull request governance`,
  ``,
  `**Risk: ${report.risk.level.toUpperCase()}** (${String(files.length)} changed files)`,
  ...(report.risk.areas.length > 0
    ? [
        ``,
        `High-risk areas touched: extra review, the security checklist and integration tests apply.`,
        ...report.risk.areas.map((entry) => `- ${entry.area}: ${entry.files.join(", ")}`),
      ]
    : []),
  ``,
  report.findings.length === 0
    ? `All governance checks passed.`
    : `${String(report.findings.length)} finding(s):`,
  ...report.findings.map((finding) => `- \`${finding.rule}\` ${finding.message}`),
].join("\n");

console.info(summary);
const summaryFile = process.env.GITHUB_STEP_SUMMARY;
if (inGitHubActions && summaryFile !== undefined) appendFileSync(summaryFile, `${summary}\n`);

for (const finding of report.findings) {
  if (!inGitHubActions) continue;
  const message = finding.message.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  const location = finding.path === undefined ? "" : `file=${finding.path},`;
  console.info(`::error ${location}title=${finding.rule}::${message}`);
}

if (body === undefined) {
  console.info("\n(PR description checks skipped: they run in CI on pull requests.)");
}
if (report.findings.length > 0) process.exitCode = 1;

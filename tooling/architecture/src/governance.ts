import { matchesGlob } from "./paths";
import { hasUseClientDirective } from "./source";

/**
 * Pull request governance: risk classification and change-level rules that a per-file
 * checker cannot see (what changed, what the author declared, which tests came with it).
 * Pure: the CLI gathers git and GitHub data and passes it in. Process and rationale:
 * docs/ci-cd/pull-request-governance.md.
 */

export type RiskLevel = "low" | "medium" | "high";

const RISK_ORDER: Readonly<Record<RiskLevel, number>> = { low: 0, medium: 1, high: 2 };

export type ChangeStatus = "added" | "modified" | "deleted" | "renamed";

export interface ChangedFile {
  readonly status: ChangeStatus;
  /** Repository-relative path after the change (for renames, the new path). */
  readonly path: string;
  /** For renames, the path before the change. */
  readonly previousPath?: string;
}

export interface RiskRule {
  readonly area: string;
  readonly globs: readonly string[];
  /** Code changes in this area must come with integration tests (or a written justification). */
  readonly requiresIntegrationTests: boolean;
}

/**
 * High-risk areas. A change touching any of them needs extra review, the security checklist
 * and, where the area guards data, integration tests. Keep in sync with CODEOWNERS once
 * there are owners.
 */
export const HIGH_RISK_RULES: readonly RiskRule[] = [
  {
    area: "authentication and sessions",
    globs: [
      "apps/web/src/modules/auth/**",
      "apps/web/src/proxy.ts",
      "apps/web/src/app/api/auth/**",
    ],
    requiresIntegrationTests: true,
  },
  {
    area: "authorization and tenant isolation",
    globs: [
      "packages/permissions/src/**",
      "apps/web/src/modules/organizations/**",
      "apps/web/tests/integration/tenant-isolation.int.test.ts",
    ],
    requiresIntegrationTests: true,
  },
  {
    area: "billing and payments",
    globs: [
      "apps/web/src/modules/billing/**",
      "apps/web/src/modules/payments/**",
      "apps/web/src/app/api/**/billing/**",
      "apps/web/src/app/api/**/payments/**",
    ],
    requiresIntegrationTests: true,
  },
  {
    area: "file uploads and storage",
    globs: [
      "packages/storage/src/**",
      "apps/web/src/modules/assets/**",
      "apps/web/src/modules/uploads/**",
    ],
    requiresIntegrationTests: true,
  },
  {
    area: "database schema and migrations",
    globs: ["packages/database/prisma/schema.prisma", "packages/database/prisma/migrations/**"],
    requiresIntegrationTests: true,
  },
  {
    area: "external integrations and webhooks",
    globs: [
      "apps/web/src/modules/integrations/**",
      "apps/web/src/modules/webhooks/**",
      "apps/web/src/app/api/**/webhooks/**",
    ],
    requiresIntegrationTests: true,
  },
  {
    area: "security configuration",
    globs: [
      "apps/web/src/lib/security/**",
      "apps/web/src/lib/api/**",
      "apps/web/src/lib/server/env.ts",
      "apps/web/src/lib/server/rate-limit.ts",
      "apps/web/src/lib/server/audit.ts",
      "apps/web/next.config.ts",
      "packages/config/src/**",
      ".github/workflows/**",
      ".github/actions/**",
      ".github/CODEOWNERS",
      "tooling/architecture/src/**",
      "pnpm-workspace.yaml",
    ],
    requiresIntegrationTests: false,
  },
];

/** Low-risk paths: documentation, copy and isolated styling. Everything else is medium. */
export const LOW_RISK_GLOBS: readonly string[] = [
  "**/*.md",
  "docs/**",
  "LICENSE",
  ".github/ISSUE_TEMPLATE/**",
  ".github/PULL_REQUEST_TEMPLATE.md",
  ".claude/**",
  "apps/web/public/**",
  "**/*.css",
];

export interface RiskAssessment {
  readonly level: RiskLevel;
  /** High-risk areas touched, with the files that touched them. */
  readonly areas: readonly { readonly area: string; readonly files: readonly string[] }[];
}

function touchedPaths(file: ChangedFile): string[] {
  return file.previousPath === undefined ? [file.path] : [file.path, file.previousPath];
}

export function highRiskRulesFor(filePath: string): RiskRule[] {
  return HIGH_RISK_RULES.filter((rule) => rule.globs.some((glob) => matchesGlob(filePath, glob)));
}

export function classifyRisk(files: readonly ChangedFile[]): RiskAssessment {
  const areas = new Map<string, Set<string>>();
  let level: RiskLevel = "low";
  for (const file of files) {
    for (const filePath of touchedPaths(file)) {
      const rules = highRiskRulesFor(filePath);
      for (const rule of rules) {
        const set = areas.get(rule.area) ?? new Set<string>();
        set.add(filePath);
        areas.set(rule.area, set);
      }
      if (rules.length > 0) level = "high";
      else if (level === "low" && !LOW_RISK_GLOBS.some((glob) => matchesGlob(filePath, glob))) {
        level = "medium";
      }
    }
  }
  return {
    level,
    areas: [...areas].map(([area, set]) => ({ area, files: [...set].sort() })),
  };
}

// ── Pull request body ─────────────────────────────────────────────────────────

const CHECKED_RISK = /^\s*[-*]\s*\[[xX]\]\s*\**\s*(low|medium|high)\b/gim;
const SECURITY_NONE = /^\s*[-*]\s*\[[xX]\]\s*This PR changes \*\*none\*\*/im;
const NO_INTEGRATION_JUSTIFICATION = /^\s*No integration tests because:\s*(?<reason>[^\n]*?)\s*$/im;

/** Template guidance lives in HTML comments; only what the author wrote counts. */
function stripComments(body: string): string {
  return body.replace(/<!--[\s\S]*?(?:-->|$)/g, "");
}

/** The risk levels ticked in the PR template's "Risk" section. */
export function declaredRiskLevels(body: string): RiskLevel[] {
  return [...stripComments(body).matchAll(CHECKED_RISK)].flatMap((match) => {
    const level = match[1]?.toLowerCase();
    return isRiskLevel(level) ? [level] : [];
  });
}

function isRiskLevel(value: string | undefined): value is RiskLevel {
  return value === "low" || value === "medium" || value === "high";
}

export function integrationTestJustification(body: string): string | undefined {
  const reason = NO_INTEGRATION_JUSTIFICATION.exec(stripComments(body))?.groups?.reason?.trim();
  // "<reason …>" is the template's placeholder, not a reason.
  return reason !== undefined && reason.length >= 20 && !reason.startsWith("<")
    ? reason
    : undefined;
}

export function claimsNoSecurityImpact(body: string): boolean {
  return SECURITY_NONE.test(stripComments(body));
}

// ── Titles ────────────────────────────────────────────────────────────────────

/** GitHub login of Dependabot; a user account cannot take a name ending in "[bot]". */
export const DEPENDABOT_LOGIN = "dependabot[bot]";

/**
 * The title commitlint should check. Dependabot titles its PRs "chore(deps): Bump x from 1 to 2"
 * (the prefix is ours, the capitalised "Bump" is not configurable), which commitlint's
 * subject-case rule rejects. For PRs opened by Dependabot only, that one word is lower-cased so
 * every other title rule still applies. Anyone else's title is checked exactly as written.
 */
export function titleForCommitlint(title: string, author: string | undefined): string {
  if (author !== DEPENDABOT_LOGIN) return title;
  return title.replace(/^([a-z]+(?:\([^)]*\))?!?: )Bump\b/, "$1bump");
}

// ── Branch names ──────────────────────────────────────────────────────────────

export const BRANCH_PREFIXES = [
  "feature",
  "fix",
  "hotfix",
  "refactor",
  "chore",
  "docs",
  "ci",
  "test",
  "perf",
] as const;

const BRANCH_NAME = new RegExp(`^(?:${BRANCH_PREFIXES.join("|")})/[a-z0-9][a-z0-9._-]*$`);

export function isValidBranchName(name: string): boolean {
  return BRANCH_NAME.test(name) || name.startsWith("dependabot/");
}

// ── Components ────────────────────────────────────────────────────────────────

/** Feature and shared components whose behaviour must be covered by a sibling test. */
const TESTED_COMPONENT_GLOBS = ["apps/web/src/components/**", "apps/web/src/modules/*/ui/**"];
/** shadcn/ui primitives are generated, thin wrappers over tested Radix components. */
const UNTESTED_COMPONENT_GLOBS = ["apps/web/src/components/ui/**"];

const INTERACTIVE =
  /\bon[A-Z][A-Za-z]*\s*=\s*\{|\buse(?:State|Reducer|Transition|ActionState|Optimistic)\s*\(/;

export function isInteractiveComponent(filePath: string, content: string): boolean {
  return (
    filePath.endsWith(".tsx") &&
    !/\.(?:test|spec)\.tsx$/.test(filePath) &&
    TESTED_COMPONENT_GLOBS.some((glob) => matchesGlob(filePath, glob)) &&
    !UNTESTED_COMPONENT_GLOBS.some((glob) => matchesGlob(filePath, glob)) &&
    hasUseClientDirective(content) &&
    INTERACTIVE.test(content)
  );
}

export function siblingTestPath(componentPath: string): string {
  return componentPath.replace(/\.tsx$/, ".test.tsx");
}

// ── Checks ────────────────────────────────────────────────────────────────────

export type GovernanceRuleId =
  | "branch-name"
  | "risk-declaration"
  | "security-impact"
  | "migration-immutable"
  | "component-tests"
  | "high-risk-integration-tests";

export interface GovernanceFinding {
  readonly rule: GovernanceRuleId;
  readonly message: string;
  readonly path?: string;
}

export interface PullRequestInput {
  readonly files: readonly ChangedFile[];
  readonly headRef: string;
  /** The PR description. Undefined when not checked (local runs, Dependabot). */
  readonly body: string | undefined;
  /** Reads a file of the head revision; undefined when it does not exist. */
  readonly readFile: (filePath: string) => string | undefined;
}

export interface GovernanceReport {
  readonly risk: RiskAssessment;
  readonly findings: readonly GovernanceFinding[];
}

const MIGRATION_FILE = "packages/database/prisma/migrations/*/**";

export function checkPullRequest(input: PullRequestInput): GovernanceReport {
  const findings: GovernanceFinding[] = [];
  const risk = classifyRisk(input.files);

  if (!isValidBranchName(input.headRef)) {
    findings.push({
      rule: "branch-name",
      message:
        `Branch "${input.headRef}" does not follow <type>/<short-name> ` +
        `(type: ${BRANCH_PREFIXES.join(", ")}; lowercase, digits, ".", "_", "-").`,
    });
  }

  // Applied migrations are history: production databases have already run them.
  for (const file of input.files) {
    const before = file.previousPath ?? file.path;
    if (file.status !== "added" && matchesGlob(before, MIGRATION_FILE)) {
      findings.push({
        rule: "migration-immutable",
        path: before,
        message:
          `An existing migration was ${file.status}. Never edit an applied migration; ` +
          "create a new one with `pnpm db:migrate --name <change>`.",
      });
    }
  }

  // Interactive components ship with behaviour tests.
  for (const file of input.files) {
    if (file.status === "deleted") continue;
    const content = input.readFile(file.path);
    if (content === undefined || !isInteractiveComponent(file.path, content)) continue;
    const testPath = siblingTestPath(file.path);
    if (input.readFile(testPath) === undefined) {
      findings.push({
        rule: "component-tests",
        path: file.path,
        message:
          `Interactive component changed without a behaviour test. Add ${testPath} ` +
          "(Testing Library: states, keyboard interaction, accessible names).",
      });
    }
  }

  const changedIntegrationTest = input.files.some(
    (file) => file.status !== "deleted" && file.path.endsWith(".int.test.ts"),
  );
  const needsIntegration = input.files.some(
    (file) =>
      file.status !== "deleted" &&
      !/\.(?:test|spec)\.tsx?$/.test(file.path) &&
      highRiskRulesFor(file.path).some((rule) => rule.requiresIntegrationTests),
  );

  if (input.body !== undefined) {
    const declared = declaredRiskLevels(input.body);
    const [onlyDeclared] = declared;
    if (declared.length !== 1 || onlyDeclared === undefined) {
      findings.push({
        rule: "risk-declaration",
        message: `Tick exactly one risk level in the PR description (found ${String(declared.length)}).`,
      });
    } else if (RISK_ORDER[onlyDeclared] < RISK_ORDER[risk.level]) {
      findings.push({
        rule: "risk-declaration",
        message:
          `Declared risk "${onlyDeclared}" is lower than the risk of the changed paths ("${risk.level}"` +
          (risk.areas.length > 0 ? `: ${risk.areas.map((entry) => entry.area).join(", ")}` : "") +
          "). Declare the higher level; it cannot be lowered.",
      });
    }

    if (risk.level === "high" && claimsNoSecurityImpact(input.body)) {
      findings.push({
        rule: "security-impact",
        message:
          "The PR touches security-sensitive areas but claims none under Security impact. " +
          "Untick it and complete the security checklist.",
      });
    }

    if (
      needsIntegration &&
      !changedIntegrationTest &&
      integrationTestJustification(input.body) === undefined
    ) {
      findings.push({
        rule: "high-risk-integration-tests",
        message:
          "High-risk code changed without integration tests. Add or update *.int.test.ts " +
          '(tenant isolation for data paths), or write "No integration tests because: <reason>" ' +
          "in the PR description for the reviewer to verify.",
      });
    }
  } else if (needsIntegration && !changedIntegrationTest) {
    findings.push({
      rule: "high-risk-integration-tests",
      message: "High-risk code changed without integration tests (*.int.test.ts).",
    });
  }

  return { risk, findings };
}

// ── git output ────────────────────────────────────────────────────────────────

/** Parses `git diff --name-status -M` output. Copies count as additions. */
export function parseNameStatus(output: string): ChangedFile[] {
  const files: ChangedFile[] = [];
  for (const line of output.split("\n")) {
    if (line.trim() === "") continue;
    const [code = "", first = "", second] = line.split("\t");
    const kind = code.charAt(0);
    if (kind === "R" && second !== undefined) {
      files.push({ status: "renamed", path: second, previousPath: first });
    } else if (kind === "C" && second !== undefined) {
      files.push({ status: "added", path: second });
    } else if (kind === "A") {
      files.push({ status: "added", path: first });
    } else if (kind === "D") {
      files.push({ status: "deleted", path: first });
    } else {
      files.push({ status: "modified", path: first });
    }
  }
  return files;
}

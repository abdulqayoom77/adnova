import { SENSITIVE_ENV_NAME } from "@adnova/config";

import {
  APPLICATION_FORBIDDEN_PACKAGES,
  CLIENT_FORBIDDEN_PACKAGES,
  CLIENT_FORBIDDEN_SPECIFIERS,
  DESIGN_TOKEN_EXCEPTIONS,
  DESIGN_TOKEN_GLOBS,
  DOMAIN_ALLOWED_PACKAGES,
  ENV_ACCESS_ALLOWED,
  MIGRATION_GLOBS,
  NODE_BUILTINS,
  PRESENTATION_FORBIDDEN_PACKAGES,
  PRESENTATION_GLOBS,
  SERVER_ONLY_GLOBS,
} from "./config";
import {
  isClientAdapter,
  isTestFile,
  isUnder,
  locateInModule,
  matchesGlob,
  resolveImport,
  type ImportTarget,
  type ModuleLayer,
} from "./paths";
import { findImports, hasUseClientDirective, lineAt, scanSource } from "./source";

export interface SourceFile {
  /** Repository-relative path with forward slashes. */
  readonly path: string;
  readonly content: string;
}

export interface Violation {
  readonly rule: RuleId;
  readonly path: string;
  readonly line: number;
  readonly message: string;
}

export const RULES = {
  "module-public-api": "Other code reaches a module only through its index.ts or client.ts.",
  "module-layers": "Inside a module, dependencies point inward: ui → application → domain.",
  "presentation-data-access": "Pages, components and module UI never touch the database directly.",
  "client-boundary": "Client components never import server-only code.",
  "server-only-marker": 'Server-only directories mark every file with import "server-only".',
  "env-access": "Only configuration boundaries read process.env.",
  "public-env-secret": "NEXT_PUBLIC_ variables are public; secret-looking names are forbidden.",
  "lint-suppression": "Lint/type suppressions need a written reason; ts-ignore is forbidden.",
  "package-boundary": "Packages never depend on apps, and apps never depend on each other.",
  "component-hierarchy":
    "Primitives depend on nothing app-specific; shared components never depend on modules or routes.",
  "design-tokens": "Presentation code uses design tokens, never raw palette or literal colours.",
  "migration-safety":
    "Destructive migration statements need an explicit, reasoned approval marker.",
} as const;

export type RuleId = keyof typeof RULES;

const CODE_FILE = /\.[cm]?[jt]sx?$/;

export function isCodeFile(filePath: string): boolean {
  return CODE_FILE.test(filePath) && !filePath.endsWith(".d.ts");
}

function isPackageIn(target: ImportTarget, names: readonly string[]): boolean {
  return target.kind === "package" && names.includes(target.name);
}

function isNodeBuiltin(target: ImportTarget): boolean {
  if (target.kind !== "package") return false;
  if (target.specifier.startsWith("node:")) return true;
  return NODE_BUILTINS.includes(target.specifier.split("/")[0] ?? "");
}

const ALLOWED_LAYER_DEPENDENCIES: Readonly<Record<ModuleLayer, readonly ModuleLayer[]>> = {
  domain: ["domain"],
  application: ["domain", "application"],
  infrastructure: ["domain", "application", "infrastructure"],
  ui: ["domain", "application", "ui"],
};

/** Checks a single source file. Pure: no file system access. */
export function checkFile(file: SourceFile): Violation[] {
  const violations: Violation[] = [];
  const report = (rule: RuleId, line: number, message: string): void => {
    violations.push({ rule, path: file.path, line, message });
  };

  if (MIGRATION_GLOBS.some((glob) => matchesGlob(file.path, glob))) {
    checkMigration(file, report);
    return violations;
  }

  if (!isCodeFile(file.path)) {
    checkPublicEnvNames(file, report);
    return violations;
  }

  const test = isTestFile(file.path);
  const imports = findImports(file.content).map((reference) => ({
    ...reference,
    target: resolveImport(file.path, reference.specifier),
  }));
  const own = locateInModule(file.path);
  const isPresentation = PRESENTATION_GLOBS.some((glob) => matchesGlob(file.path, glob));
  const isClient = hasUseClientDirective(file.content);

  for (const { specifier, line, target } of imports) {
    // ── module-public-api ────────────────────────────────────────────────
    const targetLocation = target.kind === "path" ? locateInModule(target.path) : undefined;
    if (
      targetLocation !== undefined &&
      targetLocation.kind !== "entry" &&
      targetLocation.module !== own?.module
    ) {
      report(
        "module-public-api",
        line,
        `"${specifier}" reaches into the internals of module "${targetLocation.module}". ` +
          `Import from "@/modules/${targetLocation.module}" (server) or "@/modules/${targetLocation.module}/client" (browser).`,
      );
    }

    // ── module-layers ────────────────────────────────────────────────────
    if (!test && own?.kind === "layer") {
      checkLayerImport(own.layer, own.module, specifier, target, targetLocation, line, report);
    }

    // ── presentation-data-access ─────────────────────────────────────────
    if (!test && isPresentation) {
      const reachesDb =
        isPackageIn(target, PRESENTATION_FORBIDDEN_PACKAGES) ||
        (target.kind === "path" && target.path === "apps/web/src/lib/server/db");
      if (reachesDb) {
        report(
          "presentation-data-access",
          line,
          `Presentation code must not import "${specifier}". Call a module service ` +
            "(via @/lib/server/services) or a server helper instead.",
        );
      }
    }

    // ── client-boundary ──────────────────────────────────────────────────
    if (isClient) {
      const serverOnlyPath =
        target.kind === "path" &&
        (isUnder(target.path, "apps/web/src/lib/server") ||
          (targetLocation?.kind === "entry" && targetLocation.entry === "index") ||
          (targetLocation?.kind === "layer" &&
            targetLocation.layer === "infrastructure" &&
            !isClientAdapter(target.path)));
      const serverOnlyPackage =
        isPackageIn(target, CLIENT_FORBIDDEN_PACKAGES) ||
        (target.kind === "package" && CLIENT_FORBIDDEN_SPECIFIERS.includes(target.specifier)) ||
        isNodeBuiltin(target);
      if (serverOnlyPath || serverOnlyPackage) {
        report(
          "client-boundary",
          line,
          `Client component imports server-only "${specifier}". Use a module's /client entry, ` +
            "pass data down as props, or call a server action.",
        );
      }
    }

    // ── package-boundary ─────────────────────────────────────────────────
    checkPackageBoundary(file.path, specifier, target, line, report);

    // ── component-hierarchy ──────────────────────────────────────────────
    if (!test) checkComponentHierarchy(file.path, specifier, target, line, report);
  }

  // ── design-tokens ────────────────────────────────────────────────────────
  if (
    !test &&
    DESIGN_TOKEN_GLOBS.some((glob) => matchesGlob(file.path, glob)) &&
    !DESIGN_TOKEN_EXCEPTIONS.some((entry) => matchesGlob(file.path, entry.glob))
  ) {
    checkDesignTokens(file, report);
  }

  // ── server-only-marker ───────────────────────────────────────────────────
  if (
    !test &&
    SERVER_ONLY_GLOBS.some((glob) => matchesGlob(file.path, glob)) &&
    !isClientAdapter(file.path) &&
    !imports.some((reference) => reference.specifier === "server-only")
  ) {
    report(
      "server-only-marker",
      1,
      'Add `import "server-only";` as the first import: this file must never reach the browser.',
    );
  }

  // ── env-access ───────────────────────────────────────────────────────────
  if (!test && !ENV_ACCESS_ALLOWED.some((entry) => matchesGlob(file.path, entry.glob))) {
    const { codeOnly } = scanSource(file.content);
    for (const match of codeOnly.matchAll(/\bprocess\s*\.\s*env\b/g)) {
      report(
        "env-access",
        lineAt(file.content, match.index),
        "Read configuration through the validated loaders (@/lib/server/env, @/lib/public-env, " +
          "or the worker's env) instead of process.env.",
      );
    }
  }

  // ── lint-suppression ─────────────────────────────────────────────────────
  for (const comment of scanSource(file.content).comments) {
    const body = comment.text.replace(/^\/\/|^\/\*|\*\/$/g, "").trim();
    const line = lineAt(file.content, comment.index);
    if (/^@ts-(?:ignore|nocheck)\b/.test(body)) {
      report("lint-suppression", line, "@ts-ignore/@ts-nocheck are forbidden. Fix the type error.");
    }
    if (/^@ts-expect-error\s*$/.test(body)) {
      report("lint-suppression", line, "@ts-expect-error needs a description of why.");
    }
    if (/^eslint-disable(?:-next-line|-line)?\b/.test(body)) {
      const [directive = "", reason] = body.split(/\s--\s/, 2);
      if (/^eslint-disable(?:-next-line|-line)?\s*$/.test(directive)) {
        report(
          "lint-suppression",
          line,
          "Name the rule(s) being disabled; never disable all rules.",
        );
      }
      if (reason === undefined || reason.trim().length < 10) {
        report(
          "lint-suppression",
          line,
          'Explain the suppression: "eslint-disable-next-line <rule> -- <why this is safe>".',
        );
      }
    }
  }

  if (!test) checkPublicEnvNames(file, report);
  return violations;
}

function checkLayerImport(
  layer: ModuleLayer,
  module: string,
  specifier: string,
  target: ImportTarget,
  targetLocation: ReturnType<typeof locateInModule>,
  line: number,
  report: (rule: RuleId, line: number, message: string) => void,
): void {
  if (target.kind === "package") {
    if (layer === "domain" && !DOMAIN_ALLOWED_PACKAGES.includes(target.name)) {
      report(
        "module-layers",
        line,
        `Domain code may only import pure packages (${DOMAIN_ALLOWED_PACKAGES.join(", ")}), not "${specifier}".`,
      );
    }
    if (layer === "application" && isPackageIn(target, APPLICATION_FORBIDDEN_PACKAGES)) {
      report(
        "module-layers",
        line,
        `Application services must not import "${specifier}". Depend on a port (interface) ` +
          "and implement it in infrastructure.",
      );
    }
    return;
  }

  if (targetLocation?.module === module) {
    if (targetLocation.kind === "entry") {
      report(
        "module-layers",
        line,
        `Inside module "${module}", import files directly instead of the module's own entry point.`,
      );
      return;
    }
    if (targetLocation.kind === "layer") {
      const allowed = ALLOWED_LAYER_DEPENDENCIES[layer].includes(targetLocation.layer);
      const clientAdapter =
        layer === "ui" && targetLocation.layer === "infrastructure" && isClientAdapter(target.path);
      if (!allowed && !clientAdapter) {
        report(
          "module-layers",
          line,
          `The ${layer} layer must not depend on the ${targetLocation.layer} layer ("${specifier}").` +
            (layer === "ui" ? " UI may only use browser-safe *-client adapters." : ""),
        );
      }
    }
    return;
  }

  // Code outside this module.
  if (layer === "domain") {
    report(
      "module-layers",
      line,
      `Domain code must not import application code ("${specifier}"). Keep domain rules self-contained.`,
    );
  } else if (layer === "application") {
    const otherModuleEntry = targetLocation?.kind === "entry" && targetLocation.entry === "index";
    if (!otherModuleEntry) {
      report(
        "module-layers",
        line,
        `Application services may depend only on their own domain and other modules' public API, not "${specifier}".`,
      );
    }
  } else if (layer === "ui" && isUnder(target.path, "apps/web/src/lib/server")) {
    report(
      "module-layers",
      line,
      `Module UI must not import server internals ("${specifier}"). Receive data as props or call a server action.`,
    );
  }
}

function checkPackageBoundary(
  filePath: string,
  specifier: string,
  target: ImportTarget,
  line: number,
  report: (rule: RuleId, line: number, message: string) => void,
): void {
  const inPackage = isUnder(filePath, "packages") || isUnder(filePath, "tooling");
  if (inPackage) {
    if (target.kind === "path" && isUnder(target.path, "apps")) {
      report(
        "package-boundary",
        line,
        `Packages must not import application code ("${specifier}").`,
      );
    }
    if (target.kind === "package" && target.name.startsWith("@/")) {
      report(
        "package-boundary",
        line,
        `The "@/" alias belongs to apps/web; packages cannot use it.`,
      );
    }
    return;
  }
  for (const app of ["web", "worker"]) {
    const ownApp = `apps/${app}`;
    if (!isUnder(filePath, ownApp)) continue;
    if (target.kind === "path" && isUnder(target.path, "apps") && !isUnder(target.path, ownApp)) {
      report(
        "package-boundary",
        line,
        `Apps must not import each other ("${specifier}"). Move shared code into a package.`,
      );
    }
  }
}

function checkPublicEnvNames(
  file: SourceFile,
  report: (rule: RuleId, line: number, message: string) => void,
): void {
  for (const match of file.content.matchAll(/\bNEXT_PUBLIC_[A-Z0-9_]+/g)) {
    if (SENSITIVE_ENV_NAME.test(match[0])) {
      report(
        "public-env-secret",
        lineAt(file.content, match.index),
        `"${match[0]}" would be inlined into browser bundles but looks like a secret. ` +
          "Keep secrets server-side without the NEXT_PUBLIC_ prefix.",
      );
    }
  }
}

function checkComponentHierarchy(
  filePath: string,
  specifier: string,
  target: ImportTarget,
  line: number,
  report: (rule: RuleId, line: number, message: string) => void,
): void {
  if (target.kind !== "path") return;
  const primitives = "apps/web/src/components/ui";
  if (isUnder(filePath, primitives)) {
    const allowed = isUnder(target.path, primitives) || target.path === "apps/web/src/lib/utils";
    if (!allowed && isUnder(target.path, "apps/web/src")) {
      report(
        "component-hierarchy",
        line,
        `Design-system primitives may import only other primitives and @/lib/utils, not "${specifier}". ` +
          "Compose app-specific behaviour in a shared or feature component instead.",
      );
    }
    return;
  }
  if (
    isUnder(filePath, "apps/web/src/components") &&
    (isUnder(target.path, "apps/web/src/modules") || isUnder(target.path, "apps/web/src/app"))
  ) {
    report(
      "component-hierarchy",
      line,
      `Shared components must not depend on modules or routes ("${specifier}"). ` +
        "Pass data and callbacks as props, or keep the component inside its module.",
    );
  }
}

const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const COLOR_UTILITY =
  "bg|text|border(?:-[trblxyse])?|ring|ring-offset|fill|stroke|from|via|to|outline|divide|placeholder|caret|accent|decoration|shadow";
/** Tailwind palette colours (`bg-blue-500`, `hover:text-white/80`) bypass the theme. */
const RAW_PALETTE_CLASS = new RegExp(
  String.raw`(?<![\w-])(?:[a-z0-9-]+:)*(?:${COLOR_UTILITY})-(?:(?:${PALETTE})-\d{2,3}|white|black)(?:/\d+)?(?![\w-])`,
  "g",
);
/** Arbitrary colour values: `bg-[#123456]`, `text-[rgb(…)]`. */
const ARBITRARY_COLOR = /-\[(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch|oklab|lab|lch)\()/g;
/** Hex colour string literals, e.g. inline styles (not fragment links such as href="#add"). */
const HEX_STRING =
  /(?<!\b(?:href|id)\s*[=:]\s*\{?\s*)(["'`])#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\1/g;

function checkDesignTokens(
  file: SourceFile,
  report: (rule: RuleId, line: number, message: string) => void,
): void {
  // Comments are blanked; strings are kept, because class names live in strings.
  const { withoutComments } = scanSource(file.content);
  for (const pattern of [RAW_PALETTE_CLASS, ARBITRARY_COLOR, HEX_STRING]) {
    for (const match of withoutComments.matchAll(pattern)) {
      report(
        "design-tokens",
        lineAt(file.content, match.index),
        `"${match[0]}" is a literal colour. Use a semantic token (bg-background, text-muted-foreground, ` +
          "border-border, bg-primary, text-destructive, …) so themes and contrast stay consistent.",
      );
    }
  }
}

/** `-- adnova:destructive-approved: <reason>` in a migration records a reviewed exception. */
const APPROVAL_MARKER = /^\s*--\s*adnova:destructive-approved:\s*\S.{9,}$/m;
const DESTRUCTIVE_STATEMENTS: readonly { readonly pattern: RegExp; readonly what: string }[] = [
  {
    pattern: /\bDROP\s+(?:TABLE|SCHEMA|TYPE|VIEW|MATERIALIZED\s+VIEW)\b/gi,
    what: "drops a database object",
  },
  { pattern: /\bDROP\s+COLUMN\b/gi, what: "drops a column" },
  { pattern: /\bTRUNCATE\b/gi, what: "truncates a table" },
  { pattern: /\bDELETE\s+FROM\b/gi, what: "deletes rows" },
  { pattern: /\bRENAME\s+(?:COLUMN\b|TO\b)/gi, what: "renames a table or column" },
  {
    pattern: /\bALTER\s+COLUMN\s+"?\w+"?\s+(?:SET\s+DATA\s+)?TYPE\b/gi,
    what: "changes a column type",
  },
  { pattern: /\bSET\s+NOT\s+NULL\b/gi, what: "makes an existing column NOT NULL" },
];

function checkMigration(
  file: SourceFile,
  report: (rule: RuleId, line: number, message: string) => void,
): void {
  if (APPROVAL_MARKER.test(file.content)) return;
  // Blank SQL line comments so prose cannot trigger a finding; offsets stay aligned.
  const sql = file.content.replace(/--[^\n]*/g, (comment) => " ".repeat(comment.length));
  for (const { pattern, what } of DESTRUCTIVE_STATEMENTS) {
    for (const match of sql.matchAll(pattern)) {
      report(
        "migration-safety",
        lineAt(file.content, match.index),
        `This migration ${what}, which can lose data or break running code. Use expand → migrate → ` +
          "contract (docs/architecture/database-rules.md). If it is intended and safe, add " +
          '"-- adnova:destructive-approved: <why this is safe>" to the migration for review.',
      );
    }
  }
}

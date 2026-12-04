import path from "node:path";

/** Repository-relative, forward-slash paths throughout. */

export const WEB_SOURCE = "apps/web/src";
const MODULES_ROOT = `${WEB_SOURCE}/modules/`;

export const MODULE_LAYERS = ["domain", "application", "infrastructure", "ui"] as const;
export type ModuleLayer = (typeof MODULE_LAYERS)[number];

export type ImportTarget =
  | { readonly kind: "path"; readonly path: string }
  | { readonly kind: "package"; readonly name: string; readonly specifier: string };

/** Resolves an import specifier to a repository path (extension-less) or a package. */
export function resolveImport(fromFile: string, specifier: string): ImportTarget {
  if (specifier.startsWith("@/") && fromFile.startsWith("apps/web/")) {
    return { kind: "path", path: `${WEB_SOURCE}/${specifier.slice(2)}` };
  }
  if (specifier === "." || specifier === ".." || /^\.\.?\//.test(specifier)) {
    return { kind: "path", path: path.posix.join(path.posix.dirname(fromFile), specifier) };
  }
  const segments = specifier.split("/");
  const name = specifier.startsWith("@") ? segments.slice(0, 2).join("/") : (segments[0] ?? "");
  return { kind: "package", name, specifier };
}

export function stripExtension(filePath: string): string {
  return filePath.replace(/\.(?:d\.)?[cm]?[jt]sx?$/, "");
}

export type ModuleLocation =
  | { readonly module: string; readonly kind: "entry"; readonly entry: "index" | "client" }
  | { readonly module: string; readonly kind: "layer"; readonly layer: ModuleLayer }
  | { readonly module: string; readonly kind: "other" };

/** Where a path sits inside `apps/web/src/modules`, or `undefined` if outside. */
export function locateInModule(filePath: string): ModuleLocation | undefined {
  if (!filePath.startsWith(MODULES_ROOT)) return undefined;
  const [module, ...rest] = stripExtension(filePath.slice(MODULES_ROOT.length)).split("/");
  if (module === undefined || module === "") return undefined;
  const first = rest[0];
  if (first === undefined || (first === "index" && rest.length === 1)) {
    return { module, kind: "entry", entry: "index" };
  }
  if (first === "client" && rest.length === 1) return { module, kind: "entry", entry: "client" };
  const layer = MODULE_LAYERS.find((candidate) => candidate === first);
  return layer === undefined ? { module, kind: "other" } : { module, kind: "layer", layer };
}

export function isTestFile(filePath: string): boolean {
  return (
    /\.(?:test|spec|int\.test)\.[cm]?[jt]sx?$/.test(filePath) || /(?:^|\/)tests\//.test(filePath)
  );
}

/** Browser-safe infrastructure adapters (e.g. `auth-client.ts`) follow this naming rule. */
export function isClientAdapter(filePath: string): boolean {
  return stripExtension(filePath).endsWith("-client");
}

export function isUnder(filePath: string, directory: string): boolean {
  return filePath === directory || filePath.startsWith(`${directory}/`);
}

/**
 * Simple glob matching for allowlists: `**` followed by a slash spans zero or more
 * directories, a trailing `**` matches everything below, and `*` stays within one segment.
 */
export function matchesGlob(filePath: string, glob: string): boolean {
  const segment = (part: string): string => part.split("*").map(escapeRegExp).join("[^/]*");
  const pattern = glob
    .split("**/")
    .map((part) => part.split("**").map(segment).join(".*"))
    .join("(?:.*/)?");
  return new RegExp(`^${pattern}$`).test(filePath);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}

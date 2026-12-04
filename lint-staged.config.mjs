/**
 * Pre-commit checks on staged files (run by .husky/pre-commit).
 *
 * File lists are split into batches: passing hundreds of paths to one command
 * exceeds the Windows command-line length limit (~8 KB).
 */
const BATCH_SIZE = 40;

/** @param {string} command @param {readonly string[]} files @returns {string[]} */
function batched(command, files) {
  const commands = [];
  for (let start = 0; start < files.length; start += BATCH_SIZE) {
    const batch = files.slice(start, start + BATCH_SIZE).map((file) => JSON.stringify(file));
    commands.push(`${command} ${batch.join(" ")}`);
  }
  return commands;
}

/** @type {import('lint-staged').Configuration} */
export default {
  "*.{ts,tsx,js,mjs,cjs}": (files) => [
    // Type-aware lint rules need Next.js's generated route types (RouteContext, typed routes),
    // which do not exist in a fresh clone.
    ...(files.some((file) => file.replaceAll("\\", "/").includes("/apps/web/"))
      ? ["pnpm --filter @adnova/web exec next typegen"]
      : []),
    ...batched("eslint --fix --max-warnings=0 --no-warn-ignored", files),
    ...batched("prettier --write", files),
    // Whole-repository scan (about a second): boundaries, client/server, env access, suppressions.
    "pnpm check:architecture",
  ],
  "*.{json,md,yml,yaml,css}": (files) => batched("prettier --write", files),
  // `prisma format` takes no file arguments; it formats the package's configured schema.
  "*.prisma": () => "pnpm --filter @adnova/database exec prisma format",
};

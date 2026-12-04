import { defineConfig } from "tsup";

/**
 * Bundles the worker and the internal @adnova/* packages (which ship TypeScript
 * source) into dist/. Third-party dependencies declared in package.json stay
 * external and are resolved from node_modules at runtime.
 */
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node26",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  splitting: false,
  noExternal: [/^@adnova\//],
});

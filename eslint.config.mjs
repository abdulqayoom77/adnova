// @ts-check
import path from "node:path";
import { fileURLToPath } from "node:url";

import eslint from "@eslint/js";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import { createTypeScriptImportResolver } from "eslint-import-resolver-typescript";
import { importX } from "eslint-plugin-import-x";
import globals from "globals";
import tseslint from "typescript-eslint";

const root = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(root, "apps/web");

/** Layers that must stay free of frameworks and infrastructure SDKs. */
const FRAMEWORK_IMPORTS = [
  {
    group: ["next", "next/*", "react", "react-dom", "react/*"],
    message: "Domain code must not depend on React/Next.js.",
  },
  {
    group: ["@prisma/*", "@adnova/database", "@adnova/database/*", "pg"],
    message: "Domain code must not depend on the database.",
  },
  {
    group: ["bullmq", "ioredis", "@adnova/queue"],
    message: "Domain code must not depend on queues/Redis.",
  },
];

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/dist/**",
      "**/coverage/**",
      "**/reports/**",
      "**/test-results/**",
      "**/playwright-report/**",
      "**/generated/**",
      "**/next-env.d.ts",
    ],
  },

  eslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,

  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.node },
      parserOptions: {
        projectService: { allowDefaultProject: ["vitest.shared.ts"] },
        tsconfigRootDir: root,
      },
    },
    plugins: { "import-x": importX },
    settings: {
      "import-x/resolver-next": [
        createTypeScriptImportResolver({
          alwaysTryTypes: true,
          project: ["tsconfig.base.json", "apps/*/tsconfig.json", "packages/*/tsconfig.json"],
        }),
      ],
    },
    rules: {
      // Correctness and clarity
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": "allow-with-description" },
      ],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" },
      ],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      eqeqeq: ["error", "always"],
      "no-console": ["error", { allow: ["info", "warn", "error"] }],

      // Module hygiene
      "import-x/no-cycle": ["error", { ignoreExternal: true }],
      "import-x/no-self-import": "error",
      "import-x/no-duplicates": "error",
      "import-x/first": "error",
      "import-x/order": [
        "error",
        {
          groups: ["builtin", "external", "internal", "parent", "sibling", "index"],
          pathGroups: [
            { pattern: "@adnova/**", group: "external", position: "after" },
            { pattern: "@/**", group: "internal" },
          ],
          pathGroupsExcludedImportTypes: ["builtin"],
          "newlines-between": "always",
          alphabetize: { order: "asc", caseInsensitive: true },
        },
      ],
    },
  },

  // Plain JavaScript config files are not type-checked.
  {
    files: ["**/*.mjs", "**/*.cjs", "**/*.js"],
    ...tseslint.configs.disableTypeChecked,
  },

  // ── Web application (Next.js + React) ──────────────────────────────────────
  ...nextCoreWebVitals.map((config) => ({
    ...config,
    files: ["apps/web/**/*.{ts,tsx}"],
    settings: { ...config.settings, next: { rootDir: webRoot } },
  })),
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      // eslint-config-next ships eslint-plugin-import; import-x covers the same ground.
      "import/no-anonymous-default-export": "off",
      "import/order": "off",
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^@/modules/[^/]+/(?!client$).+",
              message:
                "Import modules through their public entry point (`@/modules/<name>` or `@/modules/<name>/client`). Inside a module, use relative imports.",
            },
          ],
        },
      ],
    },
  },

  // Domain layers stay pure: no frameworks, database, queues or HTTP.
  {
    files: [
      "apps/*/src/modules/*/domain/**/*.{ts,tsx}",
      "packages/permissions/src/**/*.ts",
      "packages/shared/src/**/*.ts",
    ],
    rules: {
      "no-restricted-imports": ["error", { patterns: FRAMEWORK_IMPORTS }],
    },
  },

  // Tests may use looser patterns for fixtures and assertions.
  {
    files: ["**/*.test.{ts,tsx}", "**/*.spec.ts", "**/tests/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/unbound-method": "off",
    },
  },
);

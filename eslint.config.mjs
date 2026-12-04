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

/** eslint-plugin-jsx-a11y "strict" rules (plugin registered by eslint-config-next). */
const JSX_A11Y_STRICT = Object.fromEntries(
  [
    "alt-text",
    "anchor-has-content",
    "anchor-is-valid",
    "aria-activedescendant-has-tabindex",
    "aria-props",
    "aria-proptypes",
    "aria-role",
    "aria-unsupported-elements",
    "autocomplete-valid",
    "click-events-have-key-events",
    "heading-has-content",
    "html-has-lang",
    "iframe-has-title",
    "img-redundant-alt",
    "interactive-supports-focus",
    "label-has-associated-control",
    "media-has-caption",
    "mouse-events-have-key-events",
    "no-access-key",
    "no-autofocus",
    "no-distracting-elements",
    "no-interactive-element-to-noninteractive-role",
    "no-noninteractive-element-interactions",
    "no-noninteractive-element-to-interactive-role",
    "no-noninteractive-tabindex",
    "no-redundant-roles",
    "no-static-element-interactions",
    "role-has-required-aria-props",
    "role-supports-aria-props",
    "scope",
    "tabindex-no-positive",
  ].map((rule) => [`jsx-a11y/${rule}`, "error"]),
);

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
    // A stale `eslint-disable` hides nothing but still reads as an exception: remove it.
    linterOptions: { reportUnusedDisableDirectives: "error" },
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
          project: [
            "tsconfig.base.json",
            "apps/*/tsconfig.json",
            "packages/*/tsconfig.json",
            "tooling/*/tsconfig.json",
          ],
        }),
      ],
    },
    rules: {
      // Correctness and clarity
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      // `as` only; never assert an object literal into a type (use `satisfies` or annotate).
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "as", objectLiteralTypeAssertions: "never" },
      ],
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
      // Accessibility: eslint-config-next registers jsx-a11y but enables only a few rules.
      // These are the plugin's "strict" set, as errors. Rendered pages are also checked with
      // axe in Playwright (tests/e2e/accessibility.spec.ts).
      ...JSX_A11Y_STRICT,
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

  // Explicit types at boundaries: exported functions of non-UI code declare parameter and
  // return types, so a change in an implementation cannot silently change a public contract.
  // (UI components are excluded: JSX return types add noise without adding safety.)
  {
    files: [
      "packages/*/src/**/*.ts",
      "tooling/*/src/**/*.ts",
      "apps/worker/src/**/*.ts",
      "apps/web/src/lib/**/*.ts",
      "apps/web/src/modules/*/{domain,application,infrastructure}/**/*.ts",
    ],
    ignores: ["**/*.test.ts", "**/*.int.test.ts"],
    rules: {
      "@typescript-eslint/explicit-module-boundary-types": "error",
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

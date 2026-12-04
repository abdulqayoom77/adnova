---
paths:
  - "**/*.ts"
  - "**/*.tsx"
---

# TypeScript rules

Full standard: `docs/architecture/coding-standards.md`.

- The compiler is strict, including `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Satisfy it; never weaken it.
  - Indexed access returns `T | undefined`: handle it (`?? fallback`, an early return, `.at()` with a check).
  - Optional props: omit the key instead of passing `undefined` (`...(x === undefined ? {} : { x })`).
- Exported functions in packages, `lib/`, worker code and module domain/application/infrastructure declare
  their return types (ESLint `explicit-module-boundary-types`).
- At trust boundaries, use `unknown` and narrow it with Zod or type guards. Never use `any`. If a third-party type forces it,
  isolate it in one adapter with a comment explaining why.
- Type assertions: only `x as T`, only when you can state the invariant, and never on object literals (use
  `satisfies` or an annotation). `as unknown as T` is forbidden.
- No `!` non-null assertions. Prove presence with a check.
- No `@ts-ignore` / `@ts-nocheck`. `@ts-expect-error` only with a description, and only in tests.
- Errors: throw `AppError` subclasses from `@adnova/shared` for expected failures. Let unexpected errors propagate
  to the boundary (`apiRoute`, error boundaries, the worker's failure handler).
- Exhaustive `switch` over unions (ESLint `switch-exhaustiveness-check`).
- Type-only imports use inline `type` (`import { foo, type Bar } from "…"`).
- No import cycles (`import-x/no-cycle`). If you create one, the design is wrong: move the shared piece down a layer.
- Lint suppressions: `// eslint-disable-next-line <rule> -- <reason>`, naming one rule, with a real reason.
  `pnpm check:architecture` rejects anything else.

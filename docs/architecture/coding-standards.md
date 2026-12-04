# Coding standards

These apply to every TypeScript file in the repository. Most are enforced by the compiler, ESLint
(`eslint.config.mjs`) or `pnpm check:architecture`. The rest are checked in review.

## TypeScript

| Standard                              | How it is enforced                                                                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strict typing                         | `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noUnusedLocals/Parameters`        |
| Explicit types at external boundaries | ESLint `explicit-module-boundary-types` on packages, tooling, worker, `lib/`, module domain/application/infrastructure; Zod at runtime boundaries |
| No `any`                              | ESLint `no-explicit-any`; `no-unsafe-*` from `strictTypeChecked`                                                                                  |
| No `@ts-ignore` / `@ts-nocheck`       | ESLint `ban-ts-comment`; `check:architecture` `lint-suppression`                                                                                  |
| No unexplained non-null assertions    | ESLint `no-non-null-assertion`                                                                                                                    |
| No unsafe type assertions             | ESLint `consistent-type-assertions` (no object-literal assertions), `no-unnecessary-type-assertion`; review for `as`                              |
| No unused variables                   | ESLint `no-unused-vars` (`_` prefix for intentionally unused)                                                                                     |
| Consistent imports                    | ESLint `import-x/order`, `consistent-type-imports`, `no-duplicates`                                                                               |
| No circular dependencies              | ESLint `import-x/no-cycle`                                                                                                                        |
| Justified suppressions                | `check:architecture`: `eslint-disable-next-line <rule> -- <reason>` only; ESLint reports unused directives                                        |

### Rules in practice

- **Boundaries:** data entering the system (HTTP, forms, env, job payloads, third-party responses) is `unknown` until
  a Zod schema parses it. Inside the system, types are trusted.
- **`any`:** if a third-party type forces it, contain it in one adapter function. Use
  `// eslint-disable-next-line @typescript-eslint/no-explicit-any -- <library> types X as any; narrowed below`.
  Never let `any` escape that function.
- **Assertions:** prefer narrowing (`if`, `in`, Zod, `satisfies`). An `as` is acceptable only where the invariant
  is local and obvious, such as a generic correlation the compiler cannot follow. Comment it.
  `as unknown as T` is not allowed.
- **Non-null:** replace `x!` with a check that throws a meaningful error or handles absence.
- **Optional properties:** with `exactOptionalPropertyTypes`, omit keys instead of passing `undefined`:
  `...(value === undefined ? {} : { value })`.

## Error handling

- **Expected failures** throw `AppError` subclasses from `@adnova/shared`: `ValidationError`, `UnauthenticatedError`,
  `ForbiddenError`, `NotFoundError`, `ConflictError`, or an `AppError` with `RATE_LIMITED`. Each maps to an HTTP status
  and error code in one place.
- **Unexpected failures** are not caught locally just to log them. They propagate to the boundary:
  - `apiRoute` → generic 500 plus `reportError`;
  - React error boundaries;
  - BullMQ failure handling.
- Catch only to translate an error, for example Prisma `P2002` → `ConflictError`, or to add context, and keep the
  cause.
- Never swallow errors silently. Never put internal details (SQL, stack traces, secrets) in messages users see.
- Retrying cannot fix an invalid job payload, so such jobs throw `UnrecoverableError`.

## Architecture

| Standard                                                      | Enforced by                                     |
| ------------------------------------------------------------- | ----------------------------------------------- |
| Domain logic does not depend on frameworks or infrastructure  | `check:architecture` `module-layers`; ESLint    |
| Application services coordinate business operations via ports | `check:architecture` `module-layers`            |
| Infrastructure implements external integrations               | Convention + `server-only-marker`               |
| UI components never access Prisma                             | `check:architecture` `presentation-data-access` |
| Route handlers stay thin                                      | Review (see [API rules](api-rules.md))          |
| Modules expose deliberate public interfaces                   | `check:architecture` `module-public-api`        |
| Cross-module access through public exports only               | ESLint + `check:architecture`                   |

Details: [module rules](module-rules.md).

## Naming and structure

- Files: `kebab-case.ts`. React components: `PascalCase` exports in `kebab-case.tsx` files.
- Functions and variables: `camelCase`. Types and interfaces: `PascalCase`. Use `SCREAMING_SNAKE_CASE` only for true
  constants and enumerations of literals (`ErrorCode`, `PERMISSIONS`).
- Services: a `createXService(deps): XService` factory returning an interface. Repositories:
  `PrismaXRepository implements XRepository`.
- Schemas: `xInputSchema`, with `type XInput = z.infer<typeof xInputSchema>`.
- Booleans read as questions: `isActive`, `hasPermission`, `canManageMember`.
- One concept per file, with tests next to the code (`x.test.ts`).

## Comments

Explain **why**, not what: invariants, security reasoning, non-obvious trade-offs. Keep JSDoc on exported APIs short.
Delete commented-out code. TODOs reference an issue.

## Dependencies

Prefer the platform and existing dependencies. A new dependency needs a reason in the PR (maintenance, size, licence,
security). Shared versions go in the pnpm `catalog:`. Only allow-listed packages may run install scripts.

# Contributing to ADNOVA

## Workflow

1. Branch from `main`: `feat/<short-name>`, `fix/<short-name>` or `chore/<short-name>`.
2. Make small, focused commits using [Conventional Commits](https://www.conventionalcommits.org/).
3. Run `pnpm check` locally. Also run `pnpm test:integration` if you touched the database or tenant logic.
4. Open a pull request into `main`. CI must be green (the **CI passed** and security checks) before merging.
5. Squash-merge. The PR title becomes the commit message, so it must be a valid Conventional Commit.

`main` is protected: no direct pushes, no force pushes. See [branch protection](docs/ci-cd/branch-protection.md).

## Commit messages

Enforced by commitlint in the `commit-msg` hook:

```
<type>(<scope>): <summary in imperative mood>

feat(organizations): add member invitations
fix(auth): reject redirects to external origins
chore(deps): bump prisma to 7.11
```

Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`, `revert`, `style`.
Suggested scopes (a warning, not an error): `web`, `worker`, `auth`, `organizations`, `workspaces`,
`database`, `config`, `logger`, `permissions`, `queue`, `shared`, `storage`, `validation`, `ci`, `deps`, `docs`, `security`
(the list lives in `commitlint.config.mjs`).

## Git hooks

Husky installs hooks on `pnpm install`:

- **pre-commit:** lint-staged runs ESLint `--fix` and Prettier on staged files, and `prisma format` on schema changes.
- **commit-msg:** commitlint.

Do not bypass hooks with `--no-verify`. If a hook is wrong, fix the hook.

## Code standards

- **TypeScript is strict.** That includes `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Avoid `any`, `as` casts that lie, non-null `!` and `@ts-ignore`.
- **Lint rules are not switched off to make CI pass.** If a rule is genuinely wrong for a case, disable it on that line only and give the reason in the comment.
- **Respect module boundaries:**
  - Import other modules only through their `index.ts` (server) or `client.ts` (browser) entry points.
  - Domain code stays framework-free.
  - See [module boundaries](docs/architecture/modules.md).
- **Multi-tenancy:** every tenant-owned query is scoped by `organizationId` and goes through `requireAccess`. Add an integration test proving that a non-member cannot see the data.
- **Validate input** with Zod at every boundary: HTTP bodies, query strings, job payloads, env.
- **Errors:** throw the typed errors from `@adnova/shared` (`NotFoundError`, `ForbiddenError` and so on). The API layer maps them to the response envelope. Never leak internals in messages.
- **Never log secrets** or full request bodies. The logger redacts common secret keys, but do not rely on that alone.

## Adding things

| Adding…                  | Do this                                                                                                                                                                |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An env variable          | Add it to the Zod schema in `packages/config`, to `.env.example` and to [environment.md](docs/development/environment.md). Add it to `turbo.json` if a build reads it. |
| A database change        | Edit `schema.prisma`, run `pnpm db:migrate --name <change>`, and commit the migration. Never use `db push` against shared databases.                                   |
| A background job         | Add a contract in `packages/queue/src/contracts.ts`, then a handler in the worker (the compiler enforces it), plus tests.                                              |
| A permission             | Add it to `packages/permissions/src/catalogue.ts`, grant it to roles in `roles.ts`, and update the tests.                                                              |
| A dependency             | Justify it in the PR. Prefer the platform or an existing dependency. Shared versions go in the `catalog:` in `pnpm-workspace.yaml`.                                    |
| An architecture decision | Write an ADR in `docs/decisions/` from the template.                                                                                                                   |

## Tests

See [testing strategy](docs/development/testing.md). In short:

- `*.test.ts` are unit tests.
- `*.int.test.ts` are integration tests against real PostgreSQL.
- `*.spec.ts` are Playwright tests.

A bug fix comes with a test that fails without the fix.

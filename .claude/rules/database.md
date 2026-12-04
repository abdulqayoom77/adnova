---
paths:
  - "packages/database/**"
  - "apps/web/src/modules/*/infrastructure/**"
  - "apps/worker/src/jobs/**"
---

# Database and Prisma rules

Standard: `docs/architecture/database-rules.md`. For schema changes, use the `prisma-migration` skill.

- Prisma is used **only** in infrastructure: `modules/*/infrastructure/*-repository.ts`, `lib/server/*`, worker
  jobs. Never in domain, application, UI or pages.
- Repositories implement an application **port**. They return domain types (`OrganizationSummary`), not Prisma
  models. Use `select` to return exactly the needed fields.
- **Tenant scope:**
  - every query on tenant-owned data includes `organizationId` in `where`, including by-id lookups
    (`findFirst({ where: { id, organizationId } })`, never `findUnique({ where: { id } })` alone);
  - updates and deletes use `updateMany`/`deleteMany` with `organizationId`, or verify ownership in the same
    transaction.
- Multi-step writes use `db.$transaction(async (tx) => …)`.
- Map `P2002` (unique violation) to `ConflictError`. Do not leak Prisma errors upward.
- Avoid N+1 queries: fetch relations with `include`/`select` or one `where: { id: { in: ids } }` query. Never query
  inside a loop over results.
- Add an index for every new filter or sort used in a query on a large table, and say which query it serves.
- Schema conventions:
  - `@id @default(uuid(7)) @db.Uuid`;
  - snake_case `@map`/`@@map`;
  - `@db.Timestamptz(3)` with `createdAt`/`updatedAt`;
  - enums for closed sets;
  - `organizationId` plus an index on every tenant-owned model.
- Migrations:
  - `pnpm db:migrate --name <change>` and commit the SQL;
  - never `db push`;
  - never edit an applied migration;
  - destructive changes need an expand → migrate data → contract plan, stated in the PR. `pnpm check:architecture`
    rejects destructive SQL unless the migration has `-- adnova:destructive-approved: <reason>`, which only asks
    for review; `pnpm db:check-drift` fails when migrations and the schema disagree.
- After changing the schema, run `pnpm db:validate`, `pnpm db:generate` and `pnpm test:integration`.

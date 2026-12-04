---
name: prisma-migration
description: Change the ADNOVA Prisma schema safely and create a reviewed migration that protects existing data, follows tenant-scoping and naming conventions, and avoids destructive changes without an explicit expand-migrate-contract plan. Use for every schema change.
---

# Prisma migration

## When to use

For **every** change to `packages/database/prisma/schema.prisma`: new models, fields, indexes, enums, relations,
renames or removals.

## Required inputs

1. **What changes and why**, including the query it serves (needed to justify indexes).
2. **Existing data impact:** do rows exist that the change affects in any deployed environment?
3. For any **destructive** change (drop or rename a column or table, narrow a type, make a field required, change an
   enum's values): the **data migration strategy** and explicit approval to proceed.

## Read first

- `docs/architecture/database-rules.md`
- `packages/database/prisma/schema.prisma` and the latest migration in `packages/database/prisma/migrations/`.

## Workflow

1. **Classify the change:**
   - _Additive and safe:_ a new table, a nullable column, a column with a default, a new index, a new enum value.
   - _Destructive or risky:_ drop, rename, type change, `NOT NULL` without a default, unique constraint on existing
     data, enum value removal. **Stop and present an expand → migrate → contract plan.** Never do it in one step.
2. **Edit the schema** following conventions:
   - `id String @id @default(uuid(7)) @db.Uuid`; `createdAt`/`updatedAt` as `@db.Timestamptz(3)`;
   - snake_case `@map`/`@@map`;
   - tenant-owned: `organizationId String @map("organization_id") @db.Uuid`, a relation with
     `onDelete: Cascade` from the tenant root, and `@@index([organizationId, …])` matching the query;
   - workspace-owned: a composite relation `(organizationId, workspaceId)` → `Workspace(organizationId, id)`;
   - enums for closed sets.
3. `pnpm --filter @adnova/database exec prisma format` then `pnpm db:validate`.
4. **Create the migration:** `pnpm db:migrate --name <snake_case_description>`, against the local development
   database only.
5. **Read the generated SQL.** Look for `DROP`, `ALTER COLUMN ... TYPE`, `SET NOT NULL` without a default,
   table rewrites, and missing `CONCURRENTLY` considerations on large tables. If anything is unexpected, fix the schema
   and regenerate. Never hand-edit an applied migration.
6. For an expand/contract change, write a separate idempotent data-migration step (SQL in the migration or a
   one-off worker job) and document the follow-up contract migration in the PR.
7. Update repositories, ports and tests that use the changed models. Run `pnpm db:generate`.
8. Update `docs/architecture/database-rules.md` if a convention changed.

## Implementation requirements

- One logical change per migration, with a descriptive name.
- **Never:**
  - `prisma db push` against shared databases;
  - edit or delete a migration that has been applied anywhere;
  - `migrate reset` anything but your local database.
- No destructive SQL without the documented plan and approval in the PR.
- Every new tenant-owned model is covered by tenant-isolation integration tests.

## Validation

```bash
pnpm db:validate
pnpm db:generate
pnpm typecheck
pnpm db:check-drift        # migrations match the schema (against your migrated DATABASE_URL)
pnpm test:integration      # applies all migrations to the test database from scratch
pnpm check                 # includes migration-safety (destructive SQL)
```

## Definition of done

- [ ] Schema follows the conventions; `organizationId` and indexes are present for tenant data.
- [ ] Migration SQL reviewed and committed; nothing destructive, or an approved expand/contract plan is in the PR.
- [ ] Integration tests pass against a fresh database (migrations apply cleanly from zero).
- [ ] Repositories and tests updated; docs updated if conventions changed.

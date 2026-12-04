---
name: code-review
description: Review an ADNOVA change (working tree, branch or PR) against the repository's security, tenant-isolation, correctness, architecture, maintainability, test and performance standards, and report prioritized findings with file:line evidence. Use before committing significant work or when asked to review a change in this repository.
---

# ADNOVA code review

## When to use

Before committing a significant change, before opening a PR, or when asked to review a diff or PR in this
repository.

## Required inputs

- **What to review:** uncommitted changes (default), a branch (`git diff main...HEAD`), or a PR number
  (`gh pr diff <n>`).
- Optional focus: security, performance and so on.

## Read first

- `CLAUDE.md` (Never list), `docs/architecture/module-rules.md`, `docs/security/checklist.md`
- The docs for each area the diff touches (API, database, components, testing rules).

## Workflow

1. **Collect the change:** `git status`, `git diff` (plus `--cached`), or the branch/PR diff. Read every changed file
   in full, not just the hunks, and the callers of changed exports.
2. **Run the automated gates** and note their real results:
   ```bash
   pnpm check                  # format, lint, typecheck, architecture, prisma, unit tests
   pnpm check:pr               # risk level, migration immutability, required tests (vs origin/main)
   pnpm test:integration       # when data access, authorization or schema changed
   ```
3. **Review, in priority order:**
   1. **Security and tenant isolation:**
      - every protected path authenticates (`requireActor`/`requireUserForPage`);
      - every organization-scoped operation calls `requireAccess` with the right permission;
      - every query filters by `organizationId`;
      - IDs from the client are never trusted alone;
      - no secret in `NEXT_PUBLIC_*`, logs, errors or client code;
      - redirects validated;
      - webhooks verified and idempotent;
      - no new `pull_request_target` or interpolated `${{ }}` in `run:`.
   2. **Correctness:**
      - logic errors and edge cases (empty, null/undefined, duplicates, concurrency, time zones);
      - error handling uses typed errors;
      - transactions around multi-step writes;
      - migrations safe and non-destructive.
   3. **Architecture:**
      - layers point inward;
      - no deep cross-module imports;
      - no business logic in UI or route handlers;
      - Prisma only in infrastructure;
      - composition only in `services.ts`;
      - an ADR exists for any architectural change.
   4. **Tests:**
      - new behaviour has tests at the right level;
      - authorization and tenant cases exist in integration tests;
      - assertions are meaningful (not weakened, skipped or snapshot-only).
   5. **Maintainability:**
      - names, duplication and dead code;
      - explicit types at boundaries;
      - no `any` or `!` without justification;
      - suppressions carry reasons;
      - docs updated.
   6. **Performance:**
      - N+1 queries, missing indexes for new filters, unbounded lists (pagination);
      - unnecessary client components or bundle weight;
      - work that should be a background job.
   7. **Accessibility and UX** (UI changes):
      - labels, keyboard access and focus;
      - loading, empty and error states;
      - responsive layout.
4. **Verify each finding** before reporting it. Find the exact line, and describe the input or state that breaks it.
   Drop anything you cannot substantiate.

## Output

A prioritized list. Each finding has:

- severity: **blocker** (security, data loss, tenant leak, broken build), **major** (bug or missing required test),
  or **minor** (maintainability, nit);
- the `file:line`;
- what is wrong, a concrete failure scenario, and the suggested fix.

Then the gate results exactly as printed, and a one-line verdict: _ready to merge_, _merge after fixes_, or
_needs rework_. If there are no findings, say so plainly; do not invent issues.

## Definition of done

- [ ] Every changed file read; automated gates run and their results reported faithfully.
- [ ] Security and tenant isolation explicitly checked for every new data path.
- [ ] Findings verified, prioritized and actionable, with file:line references.

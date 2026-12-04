## What and why

<!-- What does this change do, and why is it needed? Link the issue if there is one. -->

## How it was tested

- [ ] Unit tests added or updated
- [ ] Integration tests added or updated (database behaviour, tenant isolation)
- [ ] End-to-end test added or updated (user-facing flows)
- [ ] Checked manually — describe below

## Checklist

- [ ] Title follows Conventional Commits (`feat(scope): …`, `fix(scope): …`)
- [ ] Every tenant-owned query is scoped by `organizationId` and goes through `requireAccess`
- [ ] Input is validated with Zod at the boundary
- [ ] No secrets, tokens or personal data in code, logs, fixtures or screenshots
- [ ] New environment variables are added to `.env.example`, the Zod schema and `docs/development/environment.md`
- [ ] Database changes ship as a reviewed migration (`pnpm db:migrate`), never `db push`
- [ ] Documentation / ADR updated if an architectural decision changed

## Screenshots

<!-- UI changes: before / after. -->

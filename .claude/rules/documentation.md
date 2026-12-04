---
paths:
  - "docs/**"
  - "**/*.md"
  - ".env.example"
  - "packages/config/src/schemas.ts"
  - "packages/database/prisma/schema.prisma"
---

# Documentation rules

- Docs change **in the same PR** as the behaviour they describe:

  | Change                      | Update                                                                                                        |
  | --------------------------- | ------------------------------------------------------------------------------------------------------------- |
  | New env var                 | `.env.example`, `docs/development/environment.md`, the Zod schema, and `turbo.json` `env` if a build reads it |
  | New module                  | `docs/architecture/overview.md` module list; the component inventory if it adds shared UI                     |
  | New shared component        | Inventory in `docs/architecture/component-standards.md`                                                       |
  | Schema change               | `docs/architecture/database-rules.md`, if a convention changed                                                |
  | New permission or role rule | `docs/security/overview.md`, if behaviour changed                                                             |
  | Architectural decision      | New ADR in `docs/decisions/` from `template.md`, listed in its README                                         |

- ADRs are append-only. Supersede a decision with a new ADR; never rewrite an accepted one.
- Write for a new contributor: state rules plainly, link to the code that enforces them, and avoid restating what
  another doc already says (link instead).
- Only describe what exists. Planned work is labelled as planned.
- Prettier formats Markdown; `pnpm format` before committing.

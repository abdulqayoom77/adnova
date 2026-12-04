---
paths:
  - "apps/web/src/app/**"
  - "apps/web/src/components/**"
  - "apps/web/src/modules/*/ui/**"
  - "apps/web/src/proxy.ts"
---

# React and Next.js rules

Next.js 16.5 App Router with React 19. `proxy.ts` replaces middleware. Typed routes are enabled.

- **Server Components by default.** Add `"use client"` only for state, effects, event handlers or browser APIs,
  and push it to the smallest leaf component.
- A `"use client"` file must not import `server-only`, `@/lib/server/*`, `@/modules/<name>` (server entry), Node
  built-ins, `next/headers`, or server packages. Use `@/modules/<name>/client`, props, or server actions.
- `app/` files are composition only. Fetch through module services (`@/lib/server/services`), authorize there, and
  render. No business rules in pages or components.
- Protected pages: the `(app)` layout calls `requireUserForPage()`. Read `headers()` before touching config so
  routes stay dynamic and builds need no secrets.
- Mutations: client forms currently submit to `/api/v1` route handlers (see `create-organization-form.tsx`).
  If you add a server action, it must:
  - start with `requireActor()`;
  - parse input with the module's Zod schema;
  - call the same module service the API uses;
  - return a small serializable result or throw;
  - call `revalidatePath`/`redirect` after success.
- Every route segment that loads data gets `loading.tsx` and `error.tsx` where a user would otherwise see a
  blank or broken screen.
- Links and redirects use `routes` from `@/lib/routes`. Validate user-supplied redirect targets with
  `safeRedirectPath`.
- Never use `dangerouslySetInnerHTML` with user content. Images use `next/image` with explicit sizes.
- Metadata via `export const metadata` or `generateMetadata`. Every page has a title.

Component specifics: `.claude/rules/components.md` and `docs/architecture/component-standards.md`.

---
name: create-component
description: Create or extend an ADNOVA React component at the right level of the design-system hierarchy (primitive, shared app component, feature component) using shadcn/ui primitives, design tokens, accessible markup and all UI states, with tests. Use for any new reusable UI or module UI.
---

# Create a component

## When to use

For any new piece of UI: a design-system primitive, a shared app component (layout, feedback, brand) or a
feature component inside a module.

## Required inputs

1. **Purpose** and where it is used.
2. **Level:**
   - `primitive`: `components/ui/`;
   - `shared`: `components/<group>/`;
   - `feature`: `modules/<name>/ui/`.
3. **Interactivity:** does it need state, effects or handlers? This decides Server vs Client Component.
4. **Data:** props in, events out. For feature components, which module schema or type it uses.

## Read first

- `docs/architecture/component-standards.md`: hierarchy, rules and **the component inventory**.
- `apps/web/src/styles/globals.css`: design tokens.
- Similar existing components: `components/feedback/empty-state.tsx` (shared, server),
  `modules/organizations/ui/create-organization-form.tsx` (feature, client form).

## Workflow

1. **Check the inventory.** Reuse or extend an existing component instead of duplicating it. Primitives come from
   shadcn/ui: run `pnpm dlx shadcn@latest add <name>` in `apps/web` rather than hand-writing Radix wrappers.
2. **Choose the level.** A component may import only from levels below it.
   - Primitives: no app imports (except `@/lib/utils`), no data.
   - Shared: primitives only.
   - Feature: primitives, shared components, and its own module's schemas, types and `*-client` adapters.
3. **Server or client.** Default to a Server Component. Add `"use client"` only where interaction needs it, and split
   a large component so only the interactive leaf is a client component.
4. **API design:**
   - an exported `XProps` interface;
   - accepts `className` (merged with `cn()`);
   - spreads remaining native props on the root element for primitives;
   - variants with `cva`, callbacks named `onX`, composition through `children`.
5. **States:**
   - loading (a skeleton or `aria-busy`), empty (`EmptyState`), error (`ErrorState`, or `role="alert"`
     for form errors);
   - disabled (`disabled` plus a visual state), and pending for submits.
6. **Forms:**
   - use `Label` and `Input`;
   - choose controlled or uncontrolled deliberately;
   - validate with the module's Zod schema on submit;
   - show field errors next to fields and a summary in `role="alert"`;
   - disable submit while pending.
7. **Accessibility:**
   - semantic HTML, with labels on every control and `aria-label` on icon buttons;
   - visible focus, and full keyboard operation;
   - never use colour as the only signal;
   - respect `prefers-reduced-motion` for animation.
8. **Styling:** tokens only (`bg-card`, `text-muted-foreground`, `border`, `ring-ring`, …), mobile-first responsive
   classes, no hex values or magic numbers.
9. **Exports:**
   - shared and primitive components are imported by path;
   - feature components are exported from the module's `client.ts` if client components need them from
     outside, or from `index.ts` if server-only.
10. **Inventory:** add the component to the inventory in `component-standards.md`.

## Implementation requirements

- No data fetching, Prisma, or `@/lib/server/*` in components. Pages fetch and pass props.
- Client components never import server-only code (`pnpm check:architecture` enforces it).
- No business rules in components. Call module services through pages or route handlers.
- Storybook-ready: renders from props alone, deterministic, with no hidden globals.

## Tests

`*.test.tsx` next to the component, with `// @vitest-environment jsdom`. Use Testing Library queries by role and
label. Cover each state, keyboard interaction for interactive components, and that callbacks fire.

## Validation

```bash
pnpm --filter @adnova/web test:unit
pnpm lint && pnpm typecheck && pnpm check:architecture   # jsx-a11y, hierarchy, design tokens
pnpm check:pr   # an interactive component needs a sibling *.test.tsx
pnpm test:e2e   # user flows; add new pages to tests/e2e/accessibility.spec.ts
```

## Definition of done

- [ ] Correct hierarchy level, with no duplicated primitive.
- [ ] Server Component unless interaction requires a client one.
- [ ] Loading, empty, error and disabled states handled where applicable.
- [ ] Accessible by keyboard and screen reader; labelled controls.
- [ ] Tokens only; responsive at 375px and desktop.
- [ ] Tests added; inventory updated.

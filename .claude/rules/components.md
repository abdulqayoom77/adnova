---
paths:
  - "apps/web/src/components/**"
  - "apps/web/src/modules/*/ui/**"
  - "apps/web/src/styles/**"
---

# Components and design system rules

Standard and inventory: `docs/architecture/component-standards.md`. Check the inventory **before** creating a component.

Hierarchy, from lowest to highest. Each level may import only from the levels below it:

1. `components/ui/`: design-system primitives (shadcn/ui on Radix). Presentational, no data, no app imports
   except `@/lib/utils`.
2. `components/{layout,feedback,brand}/`: shared app components built from primitives.
3. `modules/<name>/ui/`: feature components. They may use their module's schemas and types and `*-client` adapters.
4. `app/**`: page composition.

Rules:

- **Do not duplicate primitives.** Need a new one? Add it with the shadcn CLI
  (run `pnpm dlx shadcn@latest add <name>` in `apps/web`) so it matches `components.json`, then adapt it.
- Style with Tailwind utility classes and the design tokens in `src/styles/globals.css` (`bg-background`,
  `text-muted-foreground`, `border`, `ring`, …). **No hex colours or arbitrary values** when a token exists.
  Merge classes with `cn()`.
- Variants with `class-variance-authority`. Accept `className` and spread remaining props onto the root element.
- Props: explicit `interface XProps`, no `any`, callbacks named `onX`. Prefer composition (`children`, slots)
  over boolean prop explosions.
- Inputs: controlled (`value` + `onChange`) or uncontrolled (`defaultValue` + `name`), never both. Forms submit
  `FormData` to server actions or call the client adapter, and validate with the module's Zod schema.
- **Accessibility is required:**
  - semantic elements first;
  - every input has a `<Label>`;
  - icon-only buttons have `aria-label`;
  - visible focus;
  - keyboard operable (Radix handles menus and dialogs);
  - errors go in `role="alert"`;
  - colour is never the only signal.
- Every data-driven view handles the **loading, empty, error and disabled** states. Use `EmptyState` / `ErrorState`.
- Responsive: mobile-first. Test at 375px and desktop.
- Storybook readiness: components render from props alone (no hidden data fetching in levels 1–2), and export
  their props type.
- Tests: behaviour through Testing Library roles and labels (`*.test.tsx`, `// @vitest-environment jsdom`).

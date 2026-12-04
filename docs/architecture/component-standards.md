# Component standards

UI is built with React 19 Server Components, Tailwind CSS 4 and shadcn/ui (`new-york` style, Radix primitives,
lucide icons), themed by the tokens in `apps/web/src/styles/globals.css`. Use the `create-component` skill to add
components, and check the [inventory](#component-inventory) first.

## Hierarchy

| Level                       | Location                                                    | Purpose                                                                  | May import                                                      |
| --------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------- |
| 1. Design-system primitives | `components/ui/`                                            | Accessible building blocks (button, input, card…), styling only          | `@/lib/utils`, Radix, `cva`                                     |
| 2. Shared app components    | `components/{layout,feedback,brand}/`, `components/theme-*` | Reusable app patterns: empty/error states, page header, navigation, logo | Level 1                                                         |
| 3. Feature components       | `modules/<name>/ui/`                                        | UI for one business capability: forms, lists, panels                     | Levels 1–2, own module's schemas, types and `*-client` adapters |
| 4. Page composition         | `app/**`                                                    | Fetch through services, authorize, compose levels 1–3                    | Everything above, `@/lib/server/services`, module entries       |

A component never imports from a level above it. Business rules live in module services, never in components.
`pnpm check:architecture` (`component-hierarchy`) enforces this for levels 1 and 2: primitives import only other
primitives and `@/lib/utils`, and shared components never import modules or routes.

## Server and Client Components

- **Server Components by default.** They fetch nothing themselves at levels 1–3; pages pass data as props.
- Add `"use client"` only when the component needs state, effects, event handlers, refs or browser APIs. Keep the
  client boundary at the smallest leaf: a page can stay server-rendered while one button is a client component.
- Client components never import server-only code (`pnpm check:architecture` · `client-boundary`). To use a module
  from the browser, import `@/modules/<name>/client`.
- Props crossing the server→client boundary must be serializable: no functions (except server actions), class
  instances or `Date` (pass ISO strings).

## Component APIs

- Export an explicit `XProps` interface (`interface ButtonProps extends React.ComponentProps<"button">`).
- Accept `className` and merge it with `cn()`. Primitives spread remaining native props onto the root element and
  support `asChild` where composition is useful (Radix `Slot`).
- Variants use `class-variance-authority` (`buttonVariants`), not ad-hoc conditional class strings.
- Name callbacks `onX` (`onSelect`, `onOpenChange`). Prefer composition (`children`, slots such as `actions`) over
  growing lists of boolean props.
- Defaults are sensible; required props are truly required.

## Inputs and forms

- **Controlled** (`value` + `onChange`) when other UI depends on the value as it changes. **Uncontrolled**
  (`defaultValue` + `name`, read from `FormData`) for simple submit-only forms. Never mix the two on one input.
- Every input has a visible `<Label htmlFor>`. Placeholder text is not a label.
- Validate on submit with the module's **Zod schema**, the same one the API uses. Server validation is authoritative;
  client validation is for feedback.
- Show field errors next to the field (`aria-invalid`, `aria-describedby`) and a form-level message in
  `role="alert"`.
- Disable the submit button and show progress while pending. Prevent double submits.

## Accessibility

- Semantic HTML first (`button`, `a`, `nav`, `main`, headings in order). ARIA only to fill gaps.
- Every interactive element is reachable and operable by keyboard, in a logical order, with a visible focus style
  (`focus-visible:ring`). Radix primitives provide focus trapping and arrow-key navigation for menus and dialogs. Use
  them instead of custom widgets.
- Icon-only buttons have `aria-label`; decorative icons are `aria-hidden`.
- Never use colour as the only signal. Text contrast meets WCAG AA in both themes.
- Status changes are announced (`role="status"` / `role="alert"`). Respect `prefers-reduced-motion`.
- The root layout provides a skip link to `#main-content`.

## States

Every data-driven view designs for all of these:

| State    | Pattern                                                                  |
| -------- | ------------------------------------------------------------------------ |
| Loading  | `loading.tsx` per route segment, or skeletons; `aria-busy` on regions    |
| Empty    | `EmptyState` with a next action                                          |
| Error    | `error.tsx` boundary per segment, or `ErrorState`; recoverable via retry |
| Disabled | `disabled` attribute plus visual state; explain why when not obvious     |
| Pending  | Button shows progress; inputs read-only while submitting                 |

## Responsive behaviour

Mobile-first Tailwind (`base` → `sm:` → `md:` → `lg:`). Layouts work from 375px wide. Navigation collapses into
`MobileNav` below `md`. Touch targets are at least 36px (`h-9`). Test at 375px and desktop.

## Design tokens

- Colours, radius and fonts come from the CSS variables in `globals.css`, exposed as Tailwind theme colours:
  - surfaces: `background`, `foreground`, `card`, `popover`;
  - brand and status: `primary` (ADNOVA accent `#635BFF` in dark mode), `secondary`, `muted`, `accent`,
    `destructive`, `success`, `warning`;
  - lines and focus: `border`, `input`, `ring`;
  - sidebar: `sidebar-*`.
- Use token classes (`bg-card`, `text-muted-foreground`, `border-border`). **No hex values or arbitrary colours in
  components.** If a needed token is missing, add it to `globals.css` for both themes.
- Spacing and typography use Tailwind's scale. Avoid arbitrary values except to mirror a shadcn primitive.
- Light and dark themes are both first-class (next-themes, class strategy). Check both.
- Enforced by `pnpm check:architecture` (`design-tokens`) in `app/`, `components/` and module UI: Tailwind
  palette colours (`bg-blue-500`, `text-white`), arbitrary colours (`bg-[#…]`, `text-[rgb(…)]`) and hex string
  literals fail. The two exceptions (`global-error.tsx`, which renders without the stylesheet, and the viewport
  `themeColor` in `layout.tsx`) are listed with reasons in `tooling/architecture/src/config.ts`.

## Testing

- `*.test.tsx` next to the component, `// @vitest-environment jsdom`, Testing Library.
- Query by role and label (`getByRole("button", { name: "Create" })`), not by class or test id.
- Cover each state, keyboard interaction for interactive components, and callbacks.
- User flows are covered end-to-end in Playwright.
- **Enforced in CI** (`pr-governance`): a PR that adds or changes an interactive client component (handlers or
  state) in `components/` or `modules/*/ui/` must have a sibling `*.test.tsx`. Generated shadcn primitives in
  `components/ui/` are exempt.
- **Accessibility is checked twice:** ESLint runs the jsx-a11y strict rule set, and Playwright runs axe
  (WCAG 2.1 A/AA, light and dark) plus a no-horizontal-overflow check at 375px on public pages and the signed-in
  app (`tests/e2e/accessibility.spec.ts`). Add new pages to that spec.

## Component review

Every new **shared** component (levels 1–2), and every feature component that is a candidate for promotion, is
reviewed against these ten requirements. The PR checklist links here.

1. **Single responsibility.** It does one thing; its name says what.
2. **Documented API.** Exported `XProps` interface with a short comment on non-obvious props; an inventory entry.
3. **Typed props.** No `any`; callbacks named `onX`; variants via `cva`, not boolean explosions.
4. **Accessible semantics.** Native elements first, labels for inputs, `aria-label` on icon-only controls.
5. **Keyboard navigation** where interactive: reachable, operable and visibly focused.
6. **Responsive.** Mobile-first; works at 375px and on desktop.
7. **Design tokens** only (enforced).
8. **States.** Loading, error, empty and disabled, where the component can be in them.
9. **Tests** for meaningful behaviour (enforced for interactive components).
10. **No duplication.** It does not re-implement something in the [inventory](#component-inventory).

**Where a component lives.** Feature components stay in their module's `ui/`. Promote one to `components/` only when
a second module needs it _and_ it can be made module-agnostic (props in, callbacks out, no module imports). Do not
promote speculatively: the shared library is for patterns, not for every component.

## Storybook readiness

Storybook is not installed. Components are written so that adding it later is mechanical:

- levels 1–3 render from props alone (no hidden fetching, no global singletons);
- props types are exported;
- each variant is reachable through props.

Stories, when added, live next to the component as `x.stories.tsx`.

## Component inventory

Update this table whenever a shared component is added or changed.

### Level 1: primitives (`apps/web/src/components/ui/`)

| Component    | Exports                                                                                                                       | Notes                                                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `button.tsx` | `Button`, `buttonVariants`                                                                                                    | Variants `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`; sizes `default`, `sm`, `lg`, `icon`; `asChild` |
| `input.tsx`  | `Input`                                                                                                                       | Native input with token styles and `aria-invalid` styling                                                                  |
| `label.tsx`  | `Label`                                                                                                                       | Radix label                                                                                                                |
| `card.tsx`   | `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`                                                           | Surface container                                                                                                          |
| `dialog.tsx` | `Dialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogFooter`, `DialogTitle`, `DialogDescription`, `DialogClose` | Radix dialog: focus trap, Escape to close, labelled by its title                                                           |

Add with the shadcn CLI when needed (planned first): `dropdown-menu`, `select`, `textarea`, `checkbox`,
`tabs`, `tooltip`, `badge`, `avatar`, `skeleton`, `table`, `sheet`, `sonner` (toasts), `form`.

### Level 2: shared app components (`apps/web/src/components/`)

| Component                                                        | Type   | Purpose                                                    |
| ---------------------------------------------------------------- | ------ | ---------------------------------------------------------- |
| `brand/logo.tsx`: `Logo`, `LogoMark`                             | Server | ADNOVA wordmark and mark                                   |
| `feedback/empty-state.tsx`: `EmptyState`                         | Server | Icon, title, description and action for empty collections  |
| `feedback/error-state.tsx`: `ErrorState`                         | Client | Recoverable error panel with retry (used by `error.tsx`)   |
| `layout/page-header.tsx`: `PageHeader`                           | Server | Page title, description, actions slot                      |
| `layout/navigation.ts`: `appNavigation`, `NavItem`, `NavSection` | Data   | Sidebar structure; unbuilt modules show as disabled "Soon" |
| `layout/app-nav.tsx`: `AppNav`                                   | Client | Sidebar navigation with active state                       |
| `layout/mobile-nav.tsx`: `MobileNav`                             | Client | Navigation drawer below `md`                               |
| `theme-provider.tsx`: `ThemeProvider`                            | Client | next-themes provider                                       |
| `theme-toggle.tsx`: `ThemeToggle`                                | Client | Toggles between light and dark themes                      |

Future shared components belong here when two or more modules need them: data table, pagination, confirm dialog,
file dropzone, user avatar, status badge, filter bar.

### Level 3: feature components (`apps/web/src/modules/*/ui/`)

| Module        | Component                    | Type   | Exported via                     |
| ------------- | ---------------------------- | ------ | -------------------------------- |
| auth          | `AuthForm` (sign-in/sign-up) | Client | `@/modules/auth/client`          |
| auth          | `SignOutButton`              | Client | `@/modules/auth/client`          |
| organizations | `CreateOrganizationForm`     | Client | `@/modules/organizations/client` |
| organizations | `InviteMemberForm`           | Client | `@/modules/organizations/client` |
| organizations | `InvitationLinkDialog`       | Client | Internal (used by the two below) |
| organizations | `ReissueInvitationButton`    | Client | `@/modules/organizations/client` |
| organizations | `AcceptInvitationPanel`      | Client | `@/modules/organizations/client` |
| organizations | `MemberRoleSelect`           | Client | `@/modules/organizations/client` |
| organizations | `RemoveMemberButton`         | Client | `@/modules/organizations/client` |
| organizations | `LeaveOrganizationButton`    | Client | `@/modules/organizations/client` |
| organizations | `ConfirmDialog`              | Client | Internal (remove and leave)      |

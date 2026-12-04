# 0002: pnpm + Turborepo monorepo

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

The web app and the worker share configuration, database access, permissions, job contracts and errors.
Duplicating these between repositories invites drift; for example, a job payload defined differently by its
producer and its consumer.

## Decision

- **pnpm workspaces** with strict dependency isolation, a `catalog:` for shared versions, a minimum
  release age, and an allow-list for install scripts.
- **Turborepo** orchestrates `build`, `lint`, `typecheck` and the test tasks with caching and dependency
  ordering. It uses strict env mode, so tasks see only declared variables.
- **Internal packages ship TypeScript source** (`exports` → `src/index.ts`). Next.js transpiles them and tsup
  bundles them into the worker. There is no per-package build step.

## Consequences

- One install, one lockfile, atomic cross-package changes.
- Packages cannot be published to npm as they are. That is acceptable, because they are internal.
- Every package that a consumer compiles must stay compatible with both bundlers.

## Alternatives considered

- **npm or Yarn workspaces:** weaker isolation (npm) or more configuration (Yarn PnP) for no gain here.
- **Nx:** more capable, but heavier than this repository needs.
- **Compiled packages (`tsc` → `dist`):** slower feedback and stale-build bugs during development.

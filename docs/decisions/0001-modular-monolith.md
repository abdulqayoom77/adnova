# 0001: Modular monolith with a separate worker

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

ADNOVA is built by a solo developer with AI assistance and launches publicly. The product spans many
capabilities (brands, campaigns, research, AI analysis, tasks, assets, reviews, analytics) that share one
tenant model and one permission system. Operating cost and cognitive load must stay low, while the code
must not turn into a tangle as it grows.

## Decision

- One web deployable (Next.js) and one worker deployable, built from one monorepo, sharing one PostgreSQL
  database.
- Business capabilities are **modules** with domain/application/infrastructure/ui layers and public entry
  points. ESLint enforces the boundaries ([module boundaries](../architecture/module-rules.md)).
- Slow, retried or scheduled work runs in the worker through BullMQ, never inside a web request.

## Consequences

- One deploy pipeline, one database and simple transactions, with no distributed-systems failure modes.
- Boundaries depend on lint rules and review rather than on network isolation. The rules must stay strict.
- Web and worker scale independently, but they share database capacity.
- Revisit when a module needs a different runtime or independent scaling the worker cannot provide, or when
  team ownership requires independent deploys. The module structure keeps that extraction mechanical.

## Alternatives considered

- **Microservices:** high operational cost and distributed transactions, with no team-scaling benefit for a
  solo developer.
- **A single process without a worker:** AI and import jobs would hold web requests open and would be lost on
  deploys.

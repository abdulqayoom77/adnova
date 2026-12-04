# 0006: Background jobs with BullMQ

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

The product depends on work that is slow, flaky or scheduled: AI analysis and script generation, ad-library
research, analytics imports, media processing, and cleanup. That work must survive deploys, retry with
backoff, and not block web requests.

## Decision

- **BullMQ on Redis**, consumed by `apps/worker`, a separate long-running Node.js process.
- **Job contracts** (`packages/queue/src/contracts.ts`) define each job's queue, name and Zod payload schema.
  Payloads are validated when enqueued **and** when processed, because data in Redis can outlive the code
  that wrote it.
- Processors route jobs through a typed handler map. A contract without a handler is a compile error. Unknown
  jobs and invalid payloads fail as `UnrecoverableError`, with no pointless retries.
- Default job options: 5 attempts with exponential backoff starting at 5 s. Completed jobs are kept for 24 h
  (at most 1,000) and failed jobs for 7 days.
- Schedules use `upsertJobScheduler`, which is idempotent on every boot. The first job is
  `auth.purge-expired-sessions`, which runs hourly.
- Worker health: `/health/live` (process) and `/health/ready` (database + Redis). Graceful shutdown on
  SIGTERM/SIGINT with a 25 s cap.

## Consequences

- Redis becomes required infrastructure, with `noeviction` and persistence. Losing Redis loses queued jobs.
- Jobs must be idempotent, because at-least-once delivery means a job can run twice.
- Revisit if job volume or ordering needs outgrow Redis (e.g. move to a Postgres-backed queue or a managed
  queue).

## Alternatives considered

- **pg-boss (Postgres queue):** no extra infrastructure, but less mature scheduling and concurrency control, and
  it loads the primary database.
- **Serverless queues and cron (Inngest, QStash, Trigger.dev):** hosted convenience, but vendor lock-in and cost,
  and the provider has not been chosen.

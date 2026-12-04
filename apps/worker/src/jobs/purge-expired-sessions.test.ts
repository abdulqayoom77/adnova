import { describe, expect, it } from "vitest";

import { purgeExpiredSessions, type PurgeExpiredSessionsDb } from "./purge-expired-sessions";

function fakeDb() {
  const calls: { table: string; cutoff: Date }[] = [];
  const db: PurgeExpiredSessionsDb = {
    session: {
      deleteMany: ({ where }) => {
        calls.push({ table: "session", cutoff: where.expiresAt.lt });
        return Promise.resolve({ count: 3 });
      },
    },
    verification: {
      deleteMany: ({ where }) => {
        calls.push({ table: "verification", cutoff: where.expiresAt.lt });
        return Promise.resolve({ count: 1 });
      },
    },
  };
  return { db, calls };
}

describe("purgeExpiredSessions", () => {
  it("deletes rows that expired before now minus the grace period", async () => {
    const { db, calls } = fakeDb();
    const now = new Date("2026-12-04T12:00:00.000Z");

    const result = await purgeExpiredSessions(db, { graceHours: 24 }, now);

    expect(result).toEqual({
      sessionsDeleted: 3,
      verificationsDeleted: 1,
      cutoff: "2026-12-03T12:00:00.000Z",
    });
    expect(calls.map((call) => call.table)).toEqual(["session", "verification"]);
    expect(calls.every((call) => call.cutoff.toISOString() === result.cutoff)).toBe(true);
  });
});

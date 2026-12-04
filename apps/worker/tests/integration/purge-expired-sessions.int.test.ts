import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createTestPrismaClient, resetTestDatabase, uniqueSuffix } from "@adnova/database/testing";

import { purgeExpiredSessions } from "../../src/jobs/purge-expired-sessions";

const prisma = createTestPrismaClient();
const HOUR = 3_600_000;

beforeEach(async () => {
  await resetTestDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("purgeExpiredSessions (PostgreSQL)", () => {
  it("removes only records expired beyond the grace period and is idempotent", async () => {
    const now = new Date();
    const user = await prisma.user.create({
      data: { name: "Dana", email: `dana-${uniqueSuffix()}@example.test` },
    });
    const session = (offsetMs: number) => ({
      userId: user.id,
      token: `token-${uniqueSuffix()}`,
      expiresAt: new Date(now.getTime() + offsetMs),
    });

    await prisma.session.createMany({
      data: [session(-48 * HOUR), session(-2 * HOUR), session(24 * HOUR)],
    });
    await prisma.verification.create({
      data: { identifier: "email", value: "x", expiresAt: new Date(now.getTime() - 72 * HOUR) },
    });

    const first = await purgeExpiredSessions(prisma, { graceHours: 24 }, now);
    expect(first).toMatchObject({ sessionsDeleted: 1, verificationsDeleted: 1 });
    expect(await prisma.session.count()).toBe(2);

    const second = await purgeExpiredSessions(prisma, { graceHours: 24 }, now);
    expect(second).toMatchObject({ sessionsDeleted: 0, verificationsDeleted: 0 });
  });
});

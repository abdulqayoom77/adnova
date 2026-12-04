import { describe, expect, it } from "vitest";

import {
  LAST_OWNER_MESSAGE,
  assertNoViolation,
  assignableRolesFor,
  leaveViolation,
  removalViolation,
  roleChangeViolation,
  violationError,
  type MemberState,
} from "./member-management";

const member = (userId: string, role: MemberState["role"]): MemberState => ({
  userId,
  role,
  status: "ACTIVE",
});

const owner = member("owner", "OWNER");
const secondOwner = member("owner-2", "OWNER");
const admin = member("admin", "ADMIN");
const otherAdmin = member("admin-2", "ADMIN");
const manager = member("manager", "MANAGER");
const plain = member("member", "MEMBER");

describe("roleChangeViolation", () => {
  it("requires members.manage_roles", () => {
    expect(
      roleChangeViolation({ actor: manager, target: plain, activeOwnerCount: 1 }, "MANAGER"),
    ).toBe("forbidden");
    expect(
      roleChangeViolation({ actor: plain, target: plain, activeOwnerCount: 1 }, "MANAGER"),
    ).toBe("forbidden");
  });

  it("lets admins manage lower ranks, only to roles below their own", () => {
    expect(
      roleChangeViolation({ actor: admin, target: plain, activeOwnerCount: 1 }, "MANAGER"),
    ).toBeNull();
    expect(roleChangeViolation({ actor: admin, target: plain, activeOwnerCount: 1 }, "ADMIN")).toBe(
      "rank",
    );
  });

  it("rejects changing a peer or someone ranked higher", () => {
    expect(
      roleChangeViolation({ actor: admin, target: otherAdmin, activeOwnerCount: 1 }, "MEMBER"),
    ).toBe("rank");
    expect(
      roleChangeViolation({ actor: admin, target: owner, activeOwnerCount: 1 }, "MEMBER"),
    ).toBe("rank");
  });

  it("lets owners promote to admin and demote another owner while one owner remains", () => {
    expect(
      roleChangeViolation({ actor: owner, target: plain, activeOwnerCount: 1 }, "ADMIN"),
    ).toBeNull();
    expect(
      roleChangeViolation({ actor: owner, target: secondOwner, activeOwnerCount: 2 }, "ADMIN"),
    ).toBeNull();
  });

  it("never demotes the last active owner, including themselves", () => {
    expect(roleChangeViolation({ actor: owner, target: owner, activeOwnerCount: 1 }, "ADMIN")).toBe(
      "last-owner",
    );
    expect(
      roleChangeViolation({ actor: owner, target: owner, activeOwnerCount: 2 }, "ADMIN"),
    ).toBeNull();
    // A stale snapshot where the target is the only active owner is still refused.
    expect(
      roleChangeViolation({ actor: owner, target: secondOwner, activeOwnerCount: 1 }, "ADMIN"),
    ).toBe("last-owner");
  });

  it("lets members lower but never raise their own role", () => {
    expect(
      roleChangeViolation({ actor: admin, target: admin, activeOwnerCount: 1 }, "MEMBER"),
    ).toBeNull();
    expect(
      roleChangeViolation(
        { actor: member("m", "ADMIN"), target: member("m", "ADMIN"), activeOwnerCount: 1 },
        "ADMIN",
      ),
    ).toBeNull(); // unchanged role is a no-op
  });

  it("treats an unchanged role as a no-op when permitted", () => {
    expect(
      roleChangeViolation({ actor: admin, target: plain, activeOwnerCount: 1 }, "MEMBER"),
    ).toBeNull();
  });
});

describe("removalViolation", () => {
  it("requires members.remove", () => {
    expect(removalViolation({ actor: manager, target: plain, activeOwnerCount: 1 })).toBe(
      "forbidden",
    );
  });

  it("applies the same rank rules", () => {
    expect(removalViolation({ actor: admin, target: manager, activeOwnerCount: 1 })).toBeNull();
    expect(removalViolation({ actor: admin, target: otherAdmin, activeOwnerCount: 1 })).toBe(
      "rank",
    );
    expect(removalViolation({ actor: admin, target: owner, activeOwnerCount: 1 })).toBe("rank");
  });

  it("refuses removing yourself (leave instead)", () => {
    expect(removalViolation({ actor: admin, target: admin, activeOwnerCount: 1 })).toBe(
      "self-removal",
    );
  });

  it("lets an owner remove another owner, never the last active one", () => {
    expect(removalViolation({ actor: owner, target: secondOwner, activeOwnerCount: 2 })).toBeNull();
    expect(removalViolation({ actor: owner, target: secondOwner, activeOwnerCount: 1 })).toBe(
      "last-owner",
    );
  });
});

describe("leaveViolation", () => {
  it("lets anyone leave except the last active owner", () => {
    expect(leaveViolation(plain, 1)).toBeNull();
    expect(leaveViolation(admin, 1)).toBeNull();
    expect(leaveViolation(owner, 2)).toBeNull();
    expect(leaveViolation(owner, 1)).toBe("last-owner");
  });

  it("does not count a suspended owner as the last owner", () => {
    expect(leaveViolation({ ...owner, status: "SUSPENDED" }, 1)).toBeNull();
  });
});

describe("violationError", () => {
  it("maps missing permissions and rank violations to 403, self-change and last-owner to 409", () => {
    expect(violationError("forbidden")).toMatchObject({ code: "FORBIDDEN" });
    expect(violationError("rank")).toMatchObject({
      code: "FORBIDDEN",
      message:
        "You can only manage members ranked below you, and only assign roles below your own.",
    });
    expect(violationError("self-promotion")).toMatchObject({ code: "CONFLICT" });
    expect(violationError("self-removal")).toMatchObject({ code: "CONFLICT" });
    expect(violationError("last-owner")).toMatchObject({
      code: "CONFLICT",
      message: LAST_OWNER_MESSAGE,
    });
    expect(() => {
      assertNoViolation("self-promotion");
    }).toThrow("You cannot raise your own role.");
    expect(() => {
      assertNoViolation(null);
    }).not.toThrow();
  });
});

describe("assignableRolesFor", () => {
  it("lists the roles the actor may move the target to", () => {
    expect(assignableRolesFor({ actor: owner, target: plain, activeOwnerCount: 1 })).toEqual([
      "ADMIN",
      "MANAGER",
    ]);
    expect(assignableRolesFor({ actor: admin, target: plain, activeOwnerCount: 1 })).toEqual([
      "MANAGER",
    ]);
    expect(assignableRolesFor({ actor: admin, target: otherAdmin, activeOwnerCount: 1 })).toEqual(
      [],
    );
    expect(assignableRolesFor({ actor: owner, target: owner, activeOwnerCount: 1 })).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";

import {
  ORGANIZATION_ROLES,
  PERMISSIONS,
  canManageMember,
  canRemoveMember,
  hasAllPermissions,
  hasPermission,
  isPermission,
  permissionsFor,
} from "./index";

describe("permission catalogue", () => {
  it("has no duplicate permission keys", () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });

  it("recognises valid and invalid keys", () => {
    expect(isPermission("campaign.read")).toBe(true);
    expect(isPermission("campaign.launch_rockets")).toBe(false);
  });
});

describe("role policy", () => {
  it("grants owners every permission", () => {
    expect(hasAllPermissions("OWNER", PERMISSIONS)).toBe(true);
  });

  it("reserves organization deletion and billing for owners", () => {
    expect(hasPermission("ADMIN", "organization.delete")).toBe(false);
    expect(hasPermission("ADMIN", "billing.manage")).toBe(false);
    expect(hasPermission("OWNER", "organization.delete")).toBe(true);
  });

  it("is monotonic: each role holds every permission of the role below it", () => {
    const ordered = [...ORGANIZATION_ROLES].reverse(); // MEMBER → OWNER
    for (let index = 1; index < ordered.length; index += 1) {
      const lower = ordered[index - 1];
      const higher = ordered[index];
      if (lower === undefined || higher === undefined) throw new Error("unreachable");
      expect(hasAllPermissions(higher, permissionsFor(lower))).toBe(true);
    }
  });

  it("does not let members manage the team or billing", () => {
    expect(hasPermission("MEMBER", "members.invite")).toBe(false);
    expect(hasPermission("MEMBER", "members.manage_roles")).toBe(false);
    expect(hasPermission("MEMBER", "billing.manage")).toBe(false);
  });
});

describe("canManageMember", () => {
  it("never grants ownership", () => {
    expect(canManageMember("OWNER", "ADMIN", "OWNER")).toBe(false);
    expect(canManageMember("OWNER", "OWNER", "OWNER")).toBe(false);
  });

  it("lets owners manage anyone, including other owners (the caller keeps one owner)", () => {
    expect(canManageMember("OWNER", "OWNER", "ADMIN")).toBe(true);
    expect(canManageMember("OWNER", "ADMIN", "MEMBER")).toBe(true);
    expect(canManageMember("OWNER", "MEMBER", "ADMIN")).toBe(true);
  });

  it("lets admins manage lower roles, only below their own rank", () => {
    expect(canManageMember("ADMIN", "MEMBER", "MANAGER")).toBe(true);
    expect(canManageMember("ADMIN", "MANAGER", "MEMBER")).toBe(true);
    expect(canManageMember("ADMIN", "MEMBER", "ADMIN")).toBe(false);
  });

  it("prevents managing peers or higher ranks", () => {
    expect(canManageMember("ADMIN", "ADMIN")).toBe(false);
    expect(canManageMember("ADMIN", "OWNER", "MEMBER")).toBe(false);
  });

  it("requires members.manage_roles", () => {
    expect(canManageMember("MANAGER", "MEMBER")).toBe(false);
    expect(canManageMember("MEMBER", "MEMBER")).toBe(false);
  });
});

describe("canRemoveMember", () => {
  it("lets owners remove anyone (the caller keeps one owner)", () => {
    expect(canRemoveMember("OWNER", "OWNER")).toBe(true);
    expect(canRemoveMember("OWNER", "ADMIN")).toBe(true);
  });

  it("lets admins remove only lower ranks", () => {
    expect(canRemoveMember("ADMIN", "MANAGER")).toBe(true);
    expect(canRemoveMember("ADMIN", "MEMBER")).toBe(true);
    expect(canRemoveMember("ADMIN", "ADMIN")).toBe(false);
    expect(canRemoveMember("ADMIN", "OWNER")).toBe(false);
  });

  it("requires members.remove", () => {
    expect(canRemoveMember("MANAGER", "MEMBER")).toBe(false);
    expect(canRemoveMember("MEMBER", "MEMBER")).toBe(false);
  });
});

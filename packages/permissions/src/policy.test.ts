import { describe, expect, it } from "vitest";

import {
  ORGANIZATION_ROLES,
  PERMISSIONS,
  canManageMember,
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
  it("never allows granting or removing ownership", () => {
    expect(canManageMember("OWNER", "OWNER")).toBe(false);
    expect(canManageMember("OWNER", "ADMIN", "OWNER")).toBe(false);
  });

  it("lets owners manage admins and admins manage lower roles", () => {
    expect(canManageMember("OWNER", "ADMIN", "MEMBER")).toBe(true);
    expect(canManageMember("ADMIN", "MEMBER", "MANAGER")).toBe(true);
  });

  it("prevents peers and lower roles from managing each other upward", () => {
    expect(canManageMember("ADMIN", "ADMIN")).toBe(false);
    expect(canManageMember("ADMIN", "MEMBER", "ADMIN")).toBe(false);
    expect(canManageMember("MANAGER", "MEMBER")).toBe(false);
    expect(canManageMember("MEMBER", "MEMBER")).toBe(false);
  });
});

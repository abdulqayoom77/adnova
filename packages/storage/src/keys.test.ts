import { describe, expect, it } from "vitest";

import { buildObjectKey, isKeyOwnedByOrganization, sanitizeFileName } from "./index";

const organizationId = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6b";
const workspaceId = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6c";
const objectId = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6d";

describe("sanitizeFileName", () => {
  it("removes directory traversal and unsafe characters", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFileName("C:\\Users\\me\\My Video (final).MP4")).toBe("my-video-final-.mp4");
    expect(sanitizeFileName("...")).toBe("file");
  });
});

describe("buildObjectKey", () => {
  it("prefixes keys with organization and workspace", () => {
    const key = buildObjectKey({
      organizationId,
      workspaceId,
      category: "uploads",
      objectId,
      fileName: "Hook A.mov",
    });
    expect(key).toBe(`org/${organizationId}/ws/${workspaceId}/uploads/${objectId}-hook-a.mov`);
    expect(isKeyOwnedByOrganization(key, organizationId)).toBe(true);
    expect(isKeyOwnedByOrganization(key, workspaceId)).toBe(false);
  });

  it("rejects non-UUID identifiers", () => {
    expect(() =>
      buildObjectKey({
        organizationId: "../other-org",
        workspaceId,
        category: "uploads",
        objectId,
        fileName: "a.png",
      }),
    ).toThrow(/organizationId/);
  });
});

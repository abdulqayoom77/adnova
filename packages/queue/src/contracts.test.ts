import { describe, expect, it } from "vitest";

import { isJobName, jobContracts, parseJobPayload } from "./contracts";

describe("job contracts", () => {
  it("applies payload defaults", () => {
    expect(parseJobPayload("auth.purge-expired-sessions", {})).toEqual({ graceHours: 24 });
  });

  it("rejects invalid payloads", () => {
    expect(() => parseJobPayload("auth.purge-expired-sessions", { graceHours: -1 })).toThrow();
    expect(() => parseJobPayload("auth.purge-expired-sessions", { graceHours: "1" })).toThrow();
  });

  it("recognises known job names only", () => {
    expect(isJobName("auth.purge-expired-sessions")).toBe(true);
    expect(isJobName("unknown.job")).toBe(false);
    expect(isJobName("toString")).toBe(false);
  });

  it("assigns every job to a queue", () => {
    for (const contract of Object.values(jobContracts)) {
      expect(contract.queue).toBeTruthy();
    }
  });
});

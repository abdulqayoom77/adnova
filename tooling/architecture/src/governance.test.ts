import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  checkPullRequest,
  claimsNoSecurityImpact,
  classifyRisk,
  declaredRiskLevels,
  integrationTestJustification,
  isInteractiveComponent,
  isValidBranchName,
  parseNameStatus,
  titleForCommitlint,
  type ChangedFile,
  type GovernanceRuleId,
  type PullRequestInput,
} from "./governance";

const modified = (path: string): ChangedFile => ({ status: "modified", path });
const added = (path: string): ChangedFile => ({ status: "added", path });

const body = (risk: string, extra = ""): string =>
  `## Risk\n\n- [${risk === "low" ? "x" : " "}] **Low**\n- [${risk === "medium" ? "x" : " "}] **Medium**\n` +
  `- [${risk === "high" ? "x" : " "}] **High**\n\n${extra}`;

function rulesFor(input: Partial<PullRequestInput> & { files: ChangedFile[] }): GovernanceRuleId[] {
  return checkPullRequest({
    headRef: "feature/x",
    body: body("high"),
    readFile: () => undefined,
    ...input,
  }).findings.map((finding) => finding.rule);
}

describe("risk classification", () => {
  it("treats docs and styling as low risk", () => {
    expect(
      classifyRisk([modified("docs/a.md"), modified("apps/web/src/app/globals.css")]).level,
    ).toBe("low");
  });

  it("treats features and components as medium risk", () => {
    expect(
      classifyRisk([modified("docs/a.md"), modified("apps/web/src/components/x.tsx")]).level,
    ).toBe("medium");
  });

  it("treats auth, tenancy, migrations, uploads and CI as high risk and names the areas", () => {
    const risk = classifyRisk([
      modified("apps/web/src/modules/auth/infrastructure/session.ts"),
      added("packages/database/prisma/migrations/20270101000000_x/migration.sql"),
      modified(".github/workflows/ci.yml"),
      modified("packages/storage/src/index.ts"),
    ]);
    expect(risk.level).toBe("high");
    expect(risk.areas.map((entry) => entry.area)).toEqual([
      "authentication and sessions",
      "database schema and migrations",
      "security configuration",
      "file uploads and storage",
    ]);
  });

  it("counts the old path of a rename", () => {
    expect(
      classifyRisk([
        {
          status: "renamed",
          path: "apps/web/src/lib/x.ts",
          previousPath: "apps/web/src/lib/api/x.ts",
        },
      ]).level,
    ).toBe("high");
  });
});

describe("PR description parsing", () => {
  it("reads ticked risk levels and ignores HTML comments", () => {
    expect(declaredRiskLevels(body("medium"))).toEqual(["medium"]);
    expect(declaredRiskLevels("<!-- - [x] **High** -->\n- [X] Low")).toEqual(["low"]);
  });

  it("requires a substantive integration-test justification", () => {
    expect(integrationTestJustification("No integration tests because: n/a")).toBeUndefined();
    expect(
      integrationTestJustification(
        "No integration tests because: only a log message in the session helper changed",
      ),
    ).toBe("only a log message in the session helper changed");
  });
});

describe("branch names", () => {
  it("accepts typed branches and Dependabot", () => {
    expect(isValidBranchName("feature/member-invitations")).toBe(true);
    expect(isValidBranchName("hotfix/session-expiry")).toBe(true);
    expect(isValidBranchName("dependabot/npm_and_yarn/eslint-10.16.0")).toBe(true);
  });

  it("rejects untyped or nested names", () => {
    expect(isValidBranchName("my-change")).toBe(false);
    expect(isValidBranchName("feature/Member")).toBe(false);
    expect(isValidBranchName("feature/a/b")).toBe(false);
    expect(isValidBranchName("develop")).toBe(false);
  });
});

describe("checkPullRequest", () => {
  it("passes a consistent, well-formed PR", () => {
    expect(rulesFor({ files: [modified("docs/a.md")], body: body("low") })).toEqual([]);
  });

  it("rejects a declared risk lower than the paths' risk, and a missing declaration", () => {
    const files = [modified("apps/web/src/lib/security/headers.ts")];
    expect(rulesFor({ files, body: body("medium") })).toContain("risk-declaration");
    expect(rulesFor({ files, body: "nothing ticked" })).toContain("risk-declaration");
    expect(rulesFor({ files, body: body("high") })).not.toContain("risk-declaration");
  });

  it("allows declaring a higher risk than computed", () => {
    expect(rulesFor({ files: [modified("docs/a.md")], body: body("high") })).toEqual([]);
  });

  it("rejects claiming no security impact on a high-risk change", () => {
    expect(
      rulesFor({
        files: [modified(".github/workflows/ci.yml")],
        body: body("high", "- [x] This PR changes **none** of the security-sensitive areas below"),
      }),
    ).toContain("security-impact");
  });

  it("forbids editing, deleting or renaming applied migrations", () => {
    const migration = "packages/database/prisma/migrations/20261203215844_init/migration.sql";
    expect(rulesFor({ files: [modified(migration)] })).toContain("migration-immutable");
    expect(rulesFor({ files: [{ status: "deleted", path: migration }] })).toContain(
      "migration-immutable",
    );
    expect(
      rulesFor({
        files: [{ status: "renamed", path: `${migration}.bak`, previousPath: migration }],
      }),
    ).toContain("migration-immutable");
    expect(
      rulesFor({
        files: [
          added("packages/database/prisma/migrations/20270101000000_x/migration.sql"),
          added("apps/web/tests/integration/x.int.test.ts"),
        ],
      }),
    ).toEqual([]);
  });

  it("requires integration tests or a justification for high-risk data changes", () => {
    const files = [
      modified("apps/web/src/modules/organizations/application/organization-service.ts"),
    ];
    expect(rulesFor({ files })).toContain("high-risk-integration-tests");
    expect(
      rulesFor({
        files: [...files, modified("apps/web/tests/integration/tenant-isolation.int.test.ts")],
      }),
    ).not.toContain("high-risk-integration-tests");
    expect(
      rulesFor({
        files,
        body: body(
          "high",
          "No integration tests because: renamed a private variable, no behaviour change",
        ),
      }),
    ).not.toContain("high-risk-integration-tests");
    // Security configuration is high risk but is covered by its own unit tests and CI.
    expect(rulesFor({ files: [modified(".github/workflows/ci.yml")] })).toEqual([]);
  });

  it("does not let a label or missing body skip the integration-test rule", () => {
    expect(
      rulesFor({
        files: [modified("apps/web/src/modules/auth/ui/auth-form.tsx")],
        body: undefined,
      }),
    ).toContain("high-risk-integration-tests");
  });

  it("rejects badly named branches", () => {
    expect(rulesFor({ files: [modified("docs/a.md")], headRef: "wip", body: body("low") })).toEqual(
      ["branch-name"],
    );
  });

  it("requires a sibling test for changed interactive components", () => {
    const component = "apps/web/src/components/layout/theme-menu.tsx";
    const source = '"use client";\nexport function M() { return <button onClick={() => {}} />; }';
    const files = [added(component)];
    const read = (tested: boolean) => (filePath: string) =>
      filePath === component
        ? source
        : tested && filePath.endsWith(".test.tsx")
          ? "test"
          : undefined;
    expect(rulesFor({ files, body: body("medium"), readFile: read(false) })).toEqual([
      "component-tests",
    ]);
    expect(rulesFor({ files, body: body("medium"), readFile: read(true) })).toEqual([]);
  });
});

describe("interactive component detection", () => {
  const client = '"use client";\n';

  it("detects client components with handlers or state", () => {
    expect(isInteractiveComponent("apps/web/src/modules/a/ui/f.tsx", `${client}useState(0);`)).toBe(
      true,
    );
    expect(
      isInteractiveComponent("apps/web/src/components/x.tsx", `${client}<form onSubmit={s} />`),
    ).toBe(true);
  });

  it("ignores server components, primitives, pages and tests", () => {
    expect(isInteractiveComponent("apps/web/src/components/x.tsx", "<a onClick={s} />")).toBe(
      false,
    );
    expect(
      isInteractiveComponent("apps/web/src/components/ui/button.tsx", `${client}useState(0)`),
    ).toBe(false);
    expect(isInteractiveComponent("apps/web/src/app/error.tsx", `${client}onClick={r}`)).toBe(
      false,
    );
    expect(
      isInteractiveComponent("apps/web/src/components/x.test.tsx", `${client}onClick={r}`),
    ).toBe(false);
  });
});

describe("parseNameStatus", () => {
  it("parses added, modified, deleted, renamed and copied entries", () => {
    expect(
      parseNameStatus("A\ta.ts\nM\tb.ts\nD\tc.ts\nR100\told.ts\tnew.ts\nC75\tsrc.ts\tcopy.ts\n"),
    ).toEqual([
      { status: "added", path: "a.ts" },
      { status: "modified", path: "b.ts" },
      { status: "deleted", path: "c.ts" },
      { status: "renamed", path: "new.ts", previousPath: "old.ts" },
      { status: "added", path: "copy.ts" },
    ]);
  });
});

describe("the repository's PR template", () => {
  const template = readFileSync(
    new URL("../../../.github/PULL_REQUEST_TEMPLATE.md", import.meta.url),
    "utf8",
  );

  it("declares nothing until the author ticks a risk level", () => {
    expect(declaredRiskLevels(template)).toEqual([]);
    expect(declaredRiskLevels(template.replace("- [ ] **High**", "- [x] **High**"))).toEqual([
      "high",
    ]);
  });

  it("does not treat its own guidance as a justification or a security claim", () => {
    expect(integrationTestJustification(template)).toBeUndefined();
    expect(claimsNoSecurityImpact(template)).toBe(false);
    expect(
      claimsNoSecurityImpact(
        template.replace("- [ ] This PR changes **none**", "- [x] This PR changes **none**"),
      ),
    ).toBe(true);
  });
});

describe("titleForCommitlint", () => {
  const dependabot = "dependabot[bot]";

  it("lower-cases Dependabot's capitalised verb, keeping type and scope", () => {
    // Real titles of Dependabot PRs #1–#4 and a grouped update.
    expect(titleForCommitlint("chore(deps): Bump typescript from 6.0.3 to 7.0.2", dependabot)).toBe(
      "chore(deps): bump typescript from 6.0.3 to 7.0.2",
    );
    expect(
      titleForCommitlint("chore(deps): Bump postgres from 18-alpine to 19-alpine", dependabot),
    ).toBe("chore(deps): bump postgres from 18-alpine to 19-alpine");
    expect(titleForCommitlint("ci(deps): Bump the actions group with 3 updates", dependabot)).toBe(
      "ci(deps): bump the actions group with 3 updates",
    );
  });

  it("changes nothing else, so other title rules still apply to Dependabot", () => {
    expect(titleForCommitlint("Bump typescript from 6.0.3 to 7.0.2", dependabot)).toBe(
      "Bump typescript from 6.0.3 to 7.0.2",
    );
    expect(titleForCommitlint("chore(deps): Update typescript", dependabot)).toBe(
      "chore(deps): Update typescript",
    );
  });

  it("checks everyone else's title exactly as written", () => {
    const title = "chore(deps): Bump typescript from 6.0.3 to 7.0.2";
    expect(titleForCommitlint(title, "abdulqayoom77")).toBe(title);
    expect(titleForCommitlint(title, "dependabot")).toBe(title);
    expect(titleForCommitlint(title, undefined)).toBe(title);
  });
});

import { describe, expect, it } from "vitest";

import { matchesGlob, locateInModule, resolveImport } from "./paths";
import { checkFile, type RuleId } from "./rules";
import { findImports, hasUseClientDirective, scanSource } from "./source";

function rulesFor(path: string, content: string): RuleId[] {
  return checkFile({ path, content }).map((violation) => violation.rule);
}

const SERVER = 'import "server-only";\n';

describe("source scanning", () => {
  it("finds static, side-effect, re-export, dynamic and multi-line imports", () => {
    const source = [
      'import a from "a";',
      'import "b";',
      'export { c } from "c";',
      "import {",
      "  d,",
      '} from "d";',
      'const e = await import("e");',
    ].join("\n");
    expect(findImports(source).map((reference) => [reference.specifier, reference.line])).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 3],
      ["d", 6],
      ["e", 7],
    ]);
  });

  it("ignores imports in comments and regex literals that contain quotes", () => {
    const source = [
      '// import x from "commented";',
      `const pattern = /["']use client["']/;`,
      'import real from "real";',
    ].join("\n");
    expect(findImports(source).map((reference) => reference.specifier)).toEqual(["real"]);
  });

  it("ignores import-like text inside string literals", () => {
    const source = `const fixture = 'import { x } from "@/modules/a/domain/b";';\nimport real from "real";`;
    expect(findImports(source).map((reference) => reference.specifier)).toEqual(["real"]);
  });

  it("blanks strings in code-only view but keeps line numbers", () => {
    const { codeOnly } = scanSource('const a = "process.env";\nprocess.env.X;');
    expect(codeOnly.includes("process.env.X")).toBe(true);
    expect(codeOnly.split("\n")[0]?.includes("process.env")).toBe(false);
  });

  it("detects the use client directive only at the top", () => {
    expect(hasUseClientDirective('// comment\n"use client";\nexport {}')).toBe(true);
    expect(hasUseClientDirective('export const x = "use client";')).toBe(false);
  });
});

describe("paths", () => {
  it("resolves the @ alias and relative paths", () => {
    expect(resolveImport("apps/web/src/app/page.tsx", "@/modules/auth")).toEqual({
      kind: "path",
      path: "apps/web/src/modules/auth",
    });
    expect(resolveImport("apps/web/src/modules/a/ui/x.tsx", "../domain/y")).toEqual({
      kind: "path",
      path: "apps/web/src/modules/a/domain/y",
    });
    expect(resolveImport("packages/x/src/a.ts", "@prisma/client/runtime")).toMatchObject({
      kind: "package",
      name: "@prisma/client",
    });
  });

  it("locates module entries and layers", () => {
    expect(locateInModule("apps/web/src/modules/auth")).toMatchObject({ entry: "index" });
    expect(locateInModule("apps/web/src/modules/auth/index.ts")).toMatchObject({ entry: "index" });
    expect(locateInModule("apps/web/src/modules/auth/client")).toMatchObject({ entry: "client" });
    expect(locateInModule("apps/web/src/modules/auth/ui/form.tsx")).toMatchObject({ layer: "ui" });
    expect(locateInModule("apps/web/src/lib/x.ts")).toBeUndefined();
  });

  it("matches globs with zero or more directories", () => {
    expect(matchesGlob(".github/dependabot.yml", ".github/**/*.yml")).toBe(true);
    expect(matchesGlob(".github/workflows/ci.yml", ".github/**/*.yml")).toBe(true);
    expect(matchesGlob("apps/web/next.config.ts", "**/*.config.ts")).toBe(true);
    expect(matchesGlob("apps/web/src/modules/a/ui/b/c.tsx", "apps/web/src/modules/*/ui/**")).toBe(
      true,
    );
    expect(matchesGlob("apps/web/src/modules/a/domain/c.ts", "apps/web/src/modules/*/ui/**")).toBe(
      false,
    );
  });
});

describe("module-public-api", () => {
  it("rejects deep imports into another module (alias or relative)", () => {
    expect(
      rulesFor("apps/web/src/app/page.tsx", 'import { x } from "@/modules/auth/infrastructure/y";'),
    ).toContain("module-public-api");
    expect(
      rulesFor(
        "apps/web/src/modules/workspaces/application/s.ts",
        'import { x } from "../../organizations/domain/organization";',
      ),
    ).toContain("module-public-api");
  });

  it("allows public entries", () => {
    expect(rulesFor("apps/web/src/app/page.tsx", 'import { x } from "@/modules/auth";')).toEqual(
      [],
    );
    expect(
      rulesFor("apps/web/src/app/page.tsx", 'import { x } from "@/modules/auth/client";'),
    ).toEqual([]);
  });
});

describe("module-layers", () => {
  const app = "apps/web/src/modules/orgs/application/service.ts";

  it("keeps domain code pure", () => {
    expect(rulesFor("apps/web/src/modules/orgs/domain/a.ts", 'import { z } from "zod";')).toEqual(
      [],
    );
    expect(
      rulesFor("apps/web/src/modules/orgs/domain/a.ts", 'import { db } from "@adnova/database";'),
    ).toContain("module-layers");
    expect(
      rulesFor("apps/web/src/modules/orgs/domain/a.ts", 'import { s } from "../application/s";'),
    ).toContain("module-layers");
  });

  it("stops application code from reaching infrastructure or frameworks", () => {
    expect(rulesFor(app, 'import { r } from "../infrastructure/repo";')).toContain("module-layers");
    expect(rulesFor(app, 'import { headers } from "next/headers";')).toContain("module-layers");
    expect(rulesFor(app, 'import { getDb } from "@/lib/server/db";')).toContain("module-layers");
    expect(rulesFor(app, 'import { o } from "@/modules/other";')).toEqual([]);
    expect(rulesFor(app, 'import { d } from "../domain/d";')).toEqual([]);
  });

  it("lets UI use browser-safe client adapters only", () => {
    const ui = "apps/web/src/modules/auth/ui/form.tsx";
    expect(rulesFor(ui, 'import { c } from "../infrastructure/auth-client";')).toEqual([]);
    expect(rulesFor(ui, 'import { a } from "../infrastructure/better-auth";')).toContain(
      "module-layers",
    );
  });

  it("forbids importing the module's own entry point from inside", () => {
    expect(rulesFor("apps/web/src/modules/orgs/ui/a.tsx", 'import { b } from "..";')).toContain(
      "module-layers",
    );
  });
});

describe("presentation-data-access", () => {
  it("keeps database access out of pages and components", () => {
    expect(
      rulesFor("apps/web/src/app/page.tsx", 'import { PrismaClient } from "@adnova/database";'),
    ).toContain("presentation-data-access");
    expect(
      rulesFor("apps/web/src/components/x.tsx", 'import { getDb } from "@/lib/server/db";'),
    ).toContain("presentation-data-access");
    expect(
      rulesFor("apps/web/src/app/page.tsx", 'import { s } from "@/lib/server/services";'),
    ).toEqual([]);
  });
});

describe("client-boundary", () => {
  const client = (body: string): RuleId[] =>
    rulesFor("apps/web/src/app/(app)/x.tsx", `"use client";\n${body}`);

  it("rejects server-only imports in client components", () => {
    expect(client('import "server-only";')).toContain("client-boundary");
    expect(client('import { cookies } from "next/headers";')).toContain("client-boundary");
    expect(client('import { getLogger } from "@/lib/server/logger";')).toContain("client-boundary");
    expect(client('import { requireActor } from "@/modules/auth";')).toContain("client-boundary");
    expect(client('import { readFileSync } from "node:fs";')).toContain("client-boundary");
  });

  it("allows client entries and UI primitives", () => {
    expect(client('import { AuthForm } from "@/modules/auth/client";')).toEqual([]);
    expect(client('import { Button } from "@/components/ui/button";')).toEqual([]);
  });
});

describe("server-only-marker", () => {
  it("requires the marker in server directories", () => {
    expect(rulesFor("apps/web/src/lib/server/x.ts", "export const x = 1;")).toContain(
      "server-only-marker",
    );
    expect(rulesFor("apps/web/src/lib/server/x.ts", `${SERVER}export const x = 1;`)).toEqual([]);
    expect(
      rulesFor("apps/web/src/modules/auth/infrastructure/auth-client.ts", "export const x = 1;"),
    ).toEqual([]);
  });
});

describe("env-access", () => {
  it("rejects process.env outside configuration boundaries", () => {
    expect(rulesFor("apps/web/src/lib/x.ts", "const a = process.env.A;")).toContain("env-access");
    expect(rulesFor("apps/web/src/lib/server/env.ts", `${SERVER}const a = process.env.A;`)).toEqual(
      [],
    );
  });

  it("ignores mentions in strings and comments", () => {
    expect(rulesFor("apps/web/src/lib/x.ts", '// process.env\nconst a = "process.env";')).toEqual(
      [],
    );
  });
});

describe("public-env-secret", () => {
  it("flags secret-looking public variables in code and config", () => {
    expect(
      rulesFor("apps/web/src/lib/x.ts", "const k = 'NEXT_PUBLIC_STRIPE_SECRET_KEY';"),
    ).toContain("public-env-secret");
    expect(rulesFor(".env.example", "NEXT_PUBLIC_API_TOKEN=")).toContain("public-env-secret");
    expect(rulesFor(".env.example", "NEXT_PUBLIC_APP_URL=http://localhost")).toEqual([]);
  });
});

describe("lint-suppression", () => {
  it("requires a rule name and a reason", () => {
    expect(rulesFor("packages/x/src/a.ts", "// eslint-disable-next-line\nlet a;")).toContain(
      "lint-suppression",
    );
    expect(
      rulesFor("packages/x/src/a.ts", "// eslint-disable-next-line no-console\nlet a;"),
    ).toContain("lint-suppression");
    expect(
      rulesFor(
        "packages/x/src/a.ts",
        "// eslint-disable-next-line no-console -- CLI output is the product here\nlet a;",
      ),
    ).toEqual([]);
  });

  it("forbids ts-ignore and bare ts-expect-error", () => {
    expect(rulesFor("packages/x/src/a.ts", "// @ts-ignore\nlet a;")).toContain("lint-suppression");
    expect(rulesFor("packages/x/src/a.ts", "// @ts-expect-error\nlet a;")).toContain(
      "lint-suppression",
    );
  });
});

describe("package-boundary", () => {
  it("keeps packages independent of apps", () => {
    expect(
      rulesFor("packages/x/src/a.ts", 'import { y } from "../../../apps/web/src/lib/y";'),
    ).toContain("package-boundary");
    expect(rulesFor("packages/x/src/a.ts", 'import { y } from "@/lib/y";')).toContain(
      "package-boundary",
    );
  });

  it("keeps apps independent of each other", () => {
    expect(
      rulesFor("apps/worker/src/a.ts", 'import { y } from "../../web/src/lib/routes";'),
    ).toContain("package-boundary");
  });
});

describe("component-hierarchy", () => {
  it("keeps primitives free of app code", () => {
    const primitive = "apps/web/src/components/ui/button.tsx";
    expect(rulesFor(primitive, 'import { cn } from "@/lib/utils";')).toEqual([]);
    expect(rulesFor(primitive, 'import { Label } from "./label";')).toEqual([]);
    expect(rulesFor(primitive, 'import { routes } from "@/lib/routes";')).toContain(
      "component-hierarchy",
    );
    expect(rulesFor(primitive, 'import { Logo } from "@/components/brand/logo";')).toContain(
      "component-hierarchy",
    );
  });

  it("keeps shared components independent of modules and routes", () => {
    const shared = "apps/web/src/components/layout/app-nav.tsx";
    expect(rulesFor(shared, 'import { Button } from "@/components/ui/button";')).toEqual([]);
    expect(rulesFor(shared, 'import { AuthForm } from "@/modules/auth/client";')).toContain(
      "component-hierarchy",
    );
    expect(rulesFor(shared, 'import { x } from "@/app/(app)/x";')).toContain("component-hierarchy");
  });
});

describe("design-tokens", () => {
  const ui = "apps/web/src/modules/orgs/ui/card.tsx";

  it("rejects palette, arbitrary and hex colours", () => {
    expect(rulesFor(ui, '<div className="bg-blue-500 p-4" />')).toContain("design-tokens");
    expect(rulesFor(ui, '<div className="hover:text-white/80" />')).toContain("design-tokens");
    expect(rulesFor(ui, '<div className="bg-[#123456]" />')).toContain("design-tokens");
    expect(rulesFor(ui, "<div style={{ color: '#fff' }} />")).toContain("design-tokens");
  });

  it("accepts semantic tokens, anchors and comments", () => {
    expect(
      rulesFor(ui, '<div className="bg-primary text-primary-foreground border-border/50" />'),
    ).toEqual([]);
    expect(rulesFor(ui, '<a href="#add">Skip</a>')).toEqual([]);
    expect(rulesFor(ui, "// not bg-blue-500\nexport {};")).toEqual([]);
  });

  it("honours documented exceptions and ignores non-presentation code", () => {
    expect(rulesFor("apps/web/src/app/global-error.tsx", "const c = '#0b0d12';")).toEqual([]);
    expect(rulesFor("apps/web/src/lib/x.ts", "const c = '#0b0d12';")).toEqual([]);
  });
});

describe("migration-safety", () => {
  const migration = "packages/database/prisma/migrations/20270101000000_x/migration.sql";
  const rules = (sql: string): RuleId[] => rulesFor(migration, sql);

  it("flags destructive statements", () => {
    expect(rules('ALTER TABLE "a" DROP COLUMN "b";')).toContain("migration-safety");
    expect(rules('DROP TABLE "a";')).toContain("migration-safety");
    expect(rules('ALTER TABLE "a" RENAME COLUMN "b" TO "c";')).toContain("migration-safety");
    expect(rules('ALTER TABLE "a" ALTER COLUMN "b" SET DATA TYPE TEXT;')).toContain(
      "migration-safety",
    );
    expect(rules('ALTER TABLE "a" ALTER COLUMN "b" SET NOT NULL;')).toContain("migration-safety");
    expect(rules('DELETE FROM "a";')).toContain("migration-safety");
  });

  it("allows additive statements and comments", () => {
    expect(
      rules(
        '-- DROP TABLE is mentioned only here\nCREATE TABLE "a" ("id" UUID NOT NULL);\n' +
          'ALTER TABLE "a" ADD CONSTRAINT "f" FOREIGN KEY ("x") REFERENCES "b"("id") ON DELETE CASCADE;',
      ),
    ).toEqual([]);
  });

  it("accepts a reasoned approval marker only", () => {
    expect(
      rules(
        '-- adnova:destructive-approved: column unused since v1.4, contract step\nALTER TABLE "a" DROP COLUMN "b";',
      ),
    ).toEqual([]);
    expect(rules('-- adnova:destructive-approved: ok\nALTER TABLE "a" DROP COLUMN "b";')).toContain(
      "migration-safety",
    );
  });
});

/**
 * Development seed. Idempotent: safe to run repeatedly.
 *
 * Creates a demo organization and workspace. It deliberately does NOT create
 * login credentials — sign up through the web app (/sign-up), then use the
 * organization flows. Refuses to run when NODE_ENV=production.
 */
import { createPrismaClient } from "../src/client";

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed a production database.");
  }
  const connectionString = process.env.DATABASE_URL;
  if (connectionString === undefined || connectionString === "") {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
  }

  const prisma = createPrismaClient({ connectionString });
  try {
    const organization = await prisma.organization.upsert({
      where: { slug: "adnova-demo" },
      update: {},
      create: { name: "ADNOVA Demo", slug: "adnova-demo" },
    });

    await prisma.workspace.upsert({
      where: { organizationId_slug: { organizationId: organization.id, slug: "main" } },
      update: {},
      create: { organizationId: organization.id, name: "Main workspace", slug: "main" },
    });

    console.info(`Seeded organization "${organization.name}" (${organization.slug}).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

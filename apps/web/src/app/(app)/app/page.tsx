import { Building2 } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrganizationService } from "@/lib/server/services";
import { getCurrentUser } from "@/modules/auth";
import { CreateOrganizationForm } from "@/modules/organizations/client";

export const metadata: Metadata = { title: "Overview" };

const roleLabel = { OWNER: "Owner", ADMIN: "Admin", MANAGER: "Manager", MEMBER: "Member" };

export default async function OverviewPage() {
  // The layout has already verified the session; this lookup is memoized per request.
  const user = await getCurrentUser();
  if (user === null) return null;

  const organizations = await getOrganizationService().listMyOrganizations({ userId: user.id });
  const firstName = user.name.split(" ")[0] ?? user.name;

  return (
    <div className="grid gap-8">
      <PageHeader
        title={`Welcome, ${firstName}`}
        description="Your organizations and workspaces at a glance."
      />

      {organizations.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Create your first organization"
          description="Organizations hold your brands, workspaces and team. You can invite colleagues once it exists."
          action={<CreateOrganizationForm />}
        />
      ) : (
        <section aria-labelledby="organizations-heading" className="grid gap-4">
          <h2 id="organizations-heading" className="text-sm font-medium text-muted-foreground">
            Your organizations
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {organizations.map((organization) => (
              <li key={organization.id}>
                <Card className="gap-2">
                  <CardHeader>
                    <CardTitle>{organization.name}</CardTitle>
                    <CardDescription>
                      {roleLabel[organization.role]} · /{organization.slug}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

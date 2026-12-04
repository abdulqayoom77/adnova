import { Users } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { routes } from "@/lib/routes";
import { getInvitationService, getOrganizationService } from "@/lib/server/services";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/modules/auth";
import {
  InviteMemberForm,
  LeaveOrganizationButton,
  MemberRoleSelect,
  ReissueInvitationButton,
  RemoveMemberButton,
} from "@/modules/organizations/client";

export const metadata: Metadata = { title: "Team" };

const roleLabel = { OWNER: "Owner", ADMIN: "Admin", MANAGER: "Manager", MEMBER: "Member" };
const TEAM_PAGE = { page: 1, limit: 50 } as const;

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

export default async function TeamPage({ searchParams }: PageProps<"/app/team">) {
  // The layout has already verified the session; this lookup is memoized per request.
  const user = await getCurrentUser();
  if (user === null) return null;
  const actor = { userId: user.id };

  const organizations = await getOrganizationService().listMyOrganizations(actor);
  const { org } = await searchParams;
  const requested = typeof org === "string" ? org : undefined;
  const organization =
    requested === undefined
      ? organizations[0]
      : organizations.find((candidate) => candidate.id === requested);

  if (organization === undefined) {
    if (requested !== undefined) notFound();
    return (
      <div className="grid gap-8">
        <PageHeader title="Team" description="Members and invitations of your organization." />
        <EmptyState
          icon={Users}
          title="No organization yet"
          description="Create an organization first; then you can invite your team."
          action={
            <Button asChild>
              <Link href={routes.app}>Go to overview</Link>
            </Button>
          }
        />
      </div>
    );
  }

  // Authorization (members.read; pending invitations only with members.invite) is in the service.
  const team = await getInvitationService().getTeam(actor, organization.id, TEAM_PAGE);
  const canInvite = team.invitableRoles.length > 0;

  return (
    <div className="grid gap-8">
      <PageHeader title="Team" description={`Members and invitations of ${organization.name}.`} />

      {organizations.length > 1 ? (
        <nav aria-label="Organizations" className="flex flex-wrap gap-2">
          {organizations.map((candidate) => (
            <Button
              key={candidate.id}
              asChild
              size="sm"
              variant={candidate.id === organization.id ? "secondary" : "ghost"}
            >
              <Link
                href={`${routes.team}?org=${candidate.id}` as Route}
                aria-current={candidate.id === organization.id ? "page" : undefined}
              >
                {candidate.name}
              </Link>
            </Button>
          ))}
        </nav>
      ) : null}

      {canInvite ? (
        <Card>
          <CardHeader>
            {/* An h2 (not CardTitle's h3) keeps the outline in order under the page's h1. */}
            <h2 className="leading-none font-semibold tracking-tight">Invite a teammate</h2>
            <CardDescription>
              You get a link to send yourself. It works once, for that email address only, and
              expires after 7 days.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <InviteMemberForm organizationId={organization.id} roles={team.invitableRoles} />
          </CardContent>
        </Card>
      ) : null}

      {canInvite ? (
        <section aria-labelledby="pending-heading" className="grid gap-3">
          <h2 id="pending-heading" className="text-sm font-medium text-muted-foreground">
            Pending invitations ({team.pendingInvitations.total})
          </h2>
          {team.pendingInvitations.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pending invitations.</p>
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {team.pendingInvitations.items.map((invitation) => {
                return (
                  <li
                    key={invitation.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{invitation.email}</p>
                      <p
                        className={cn(
                          "text-sm",
                          invitation.isExpired ? "text-destructive" : "text-muted-foreground",
                        )}
                      >
                        {roleLabel[invitation.role]} ·{" "}
                        {invitation.isExpired ? "Expired" : "Expires"}{" "}
                        {dateFormat.format(invitation.expiresAt)}
                      </p>
                    </div>
                    <ReissueInvitationButton
                      organizationId={organization.id}
                      invitationId={invitation.id}
                      email={invitation.email}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      <section aria-labelledby="members-heading" className="grid gap-3">
        <h2 id="members-heading" className="text-sm font-medium text-muted-foreground">
          Members ({team.members.total})
        </h2>
        <ul className="divide-y rounded-xl border bg-card">
          {team.members.items.map((member) => (
            <li
              key={member.userId}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {member.name}
                  {member.isSelf ? <span className="text-muted-foreground"> (you)</span> : null}
                </p>
                <p className="truncate text-sm text-muted-foreground">{member.email}</p>
                {member.status === "SUSPENDED" ? (
                  <p className="text-sm text-muted-foreground">Suspended</p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-start gap-2 sm:justify-end">
                {member.assignableRoles.length > 0 ? (
                  <MemberRoleSelect
                    organizationId={organization.id}
                    userId={member.userId}
                    name={member.name}
                    currentRole={member.role}
                    roles={member.assignableRoles}
                  />
                ) : (
                  <p className="py-2 text-sm text-muted-foreground">{roleLabel[member.role]}</p>
                )}
                {member.canRemove ? (
                  <RemoveMemberButton
                    organizationId={organization.id}
                    organizationName={organization.name}
                    userId={member.userId}
                    name={member.name}
                  />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        {team.members.total > team.members.items.length ? (
          <p className="text-sm text-muted-foreground">
            Showing the first {team.members.items.length} of {team.members.total} members.
          </p>
        ) : null}
      </section>

      <section aria-labelledby="leave-heading" className="grid gap-3">
        <h2 id="leave-heading" className="text-sm font-medium text-muted-foreground">
          Your membership
        </h2>
        {team.canLeave ? (
          <div>
            <LeaveOrganizationButton
              organizationId={organization.id}
              organizationName={organization.name}
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            You are the only owner, so you cannot leave {organization.name}. An organization must
            keep at least one owner.
          </p>
        )}
      </section>
    </div>
  );
}

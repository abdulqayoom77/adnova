import type { Metadata } from "next";

import { getCurrentUser } from "@/modules/auth";
import { AcceptInvitationPanel } from "@/modules/organizations/client";

export const metadata: Metadata = {
  title: "Accept invitation",
  // Invitation pages are personal; keep them out of search results.
  robots: { index: false, follow: false },
};

/**
 * Public on purpose: invitees may not have an account yet. The token lives in the URL fragment,
 * which never reaches this server; the panel reads it in the browser and posts it to
 * `/api/v1/invitations/accept`, where it is verified.
 */
export default async function InvitePage() {
  const user = await getCurrentUser();
  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Join your team on ADNOVA</h1>
      <p className="mt-1.5 mb-6 text-sm text-muted-foreground">
        You have been invited to an organization.
      </p>
      <AcceptInvitationPanel signedInEmail={user?.email ?? null} />
    </>
  );
}

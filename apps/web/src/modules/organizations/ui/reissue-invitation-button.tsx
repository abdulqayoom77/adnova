"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import {
  InvitationRequestError,
  reissueInvitation,
  type IssuedInvitationDto,
} from "../infrastructure/invitations-client";

import { InvitationLinkDialog } from "./invitation-link-dialog";

export interface ReissueInvitationButtonProps {
  readonly organizationId: string;
  readonly invitationId: string;
  /** Used in the accessible name, e.g. "Re-issue link for ana@example.com". */
  readonly email: string;
}

/**
 * Pending invitations never show their old link (only its hash is stored). This button issues a
 * new link, which invalidates the previous one, and shows it once.
 */
export function ReissueInvitationButton({
  organizationId,
  invitationId,
  email,
}: ReissueInvitationButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<IssuedInvitationDto | null>(null);

  async function handleClick() {
    setPending(true);
    setError(null);
    try {
      setIssued(await reissueInvitation(organizationId, invitationId));
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof InvitationRequestError
          ? caught.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        aria-label={`Re-issue link for ${email}`}
        onClick={() => void handleClick()}
      >
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
        Re-issue link
      </Button>
      {error === null ? null : (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <InvitationLinkDialog
        issued={issued}
        onOpenChange={(open) => {
          if (!open) setIssued(null);
        }}
      />
    </div>
  );
}

"use client";

import { UserMinus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { MemberRequestError, removeMember } from "../infrastructure/members-client";

import { ConfirmDialog } from "./confirm-dialog";

export interface RemoveMemberButtonProps {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly userId: string;
  /** Used in the accessible name and the confirmation, e.g. "Remove Ana Lima". */
  readonly name: string;
}

/** Removes a member after confirmation. Their access ends with their next request. */
export function RemoveMemberButton({
  organizationId,
  organizationName,
  userId,
  name,
}: RemoveMemberButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setPending(true);
    setError(null);
    try {
      await removeMember(organizationId, userId);
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof MemberRequestError
          ? caught.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={`Remove ${name}`}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <UserMinus aria-hidden />
        Remove
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Remove ${name}?`}
        description={`${name} loses access to ${organizationName} immediately. You can invite them again later.`}
        confirmLabel="Remove member"
        pending={pending}
        error={error}
        onConfirm={() => void handleConfirm()}
      />
    </>
  );
}

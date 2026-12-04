"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

import { MemberRequestError, leaveOrganization } from "../infrastructure/members-client";

import { ConfirmDialog } from "./confirm-dialog";

export interface LeaveOrganizationButtonProps {
  readonly organizationId: string;
  readonly organizationName: string;
}

/** Leaves the organization after confirmation, then goes to the app overview. */
export function LeaveOrganizationButton({
  organizationId,
  organizationName,
}: LeaveOrganizationButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setPending(true);
    setError(null);
    try {
      await leaveOrganization(organizationId);
      router.replace(routes.app);
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof MemberRequestError
          ? caught.message
          : "Something went wrong. Please try again.",
      );
      setPending(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <LogOut aria-hidden />
        Leave organization
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Leave ${organizationName}?`}
        description="You lose access immediately. To come back, someone must invite you again."
        confirmLabel="Leave organization"
        pending={pending}
        error={error}
        onConfirm={() => void handleConfirm()}
      />
    </>
  );
}

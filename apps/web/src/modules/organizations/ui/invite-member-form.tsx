"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formText } from "@/lib/forms";

import { createInvitationInputSchema } from "../application/schemas";
import { roleLabel, type InvitableRole } from "../domain/invitation";
import {
  InvitationRequestError,
  createInvitation,
  type IssuedInvitationDto,
} from "../infrastructure/invitations-client";

import { InvitationLinkDialog } from "./invitation-link-dialog";

export interface InviteMemberFormProps {
  readonly organizationId: string;
  /** Roles the current user may invite with (from the team service). Must not be empty. */
  readonly roles: readonly InvitableRole[];
}

/** Invite by email. On success the one-time link opens in `InvitationLinkDialog`. */
export function InviteMemberForm({ organizationId, roles }: InviteMemberFormProps) {
  const router = useRouter();
  const emailId = useId();
  const roleId = useId();
  const errorId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<IssuedInvitationDto | null>(null);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = createInvitationInputSchema.safeParse({
      email: formText(data, "email"),
      role: formText(data, "role"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the email address");
      return;
    }

    setPending(true);
    setError(null);
    try {
      const result = await createInvitation(organizationId, parsed.data);
      form.reset();
      setIssued(result);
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
    <>
      <form
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
        aria-describedby={error === null ? undefined : errorId}
        className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end"
      >
        <div className="grid gap-2">
          <Label htmlFor={emailId}>Email address</Label>
          <Input
            id={emailId}
            name="email"
            type="email"
            autoComplete="off"
            required
            maxLength={320}
            readOnly={pending}
            aria-invalid={error !== null}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={roleId}>Role</Label>
          <select
            id={roleId}
            name="role"
            defaultValue={roles.includes("MEMBER") ? "MEMBER" : roles[0]}
            disabled={pending}
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
          >
            {roles.map((role) => (
              <option key={role} value={role}>
                {roleLabel(role)}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Create invite link
        </Button>
        {error === null ? null : (
          <p id={errorId} role="alert" className="text-sm text-destructive sm:col-span-3">
            {error}
          </p>
        )}
      </form>
      <InvitationLinkDialog
        issued={issued}
        onOpenChange={(open) => {
          if (!open) setIssued(null);
        }}
      />
    </>
  );
}

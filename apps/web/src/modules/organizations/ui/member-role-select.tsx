"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import type { OrganizationRole } from "@adnova/permissions";

import { Label } from "@/components/ui/label";

import { roleLabel } from "../domain/invitation";
import type { AssignableRole } from "../domain/member-management";
import { MemberRequestError, changeMemberRole } from "../infrastructure/members-client";

export interface MemberRoleSelectProps {
  readonly organizationId: string;
  readonly userId: string;
  /** Used in the accessible name, e.g. "Role for Ana Lima". */
  readonly name: string;
  readonly currentRole: OrganizationRole;
  /** Roles the viewer may assign (from the team view); the current role is always listed. */
  readonly roles: readonly AssignableRole[];
}

/** Changes a member's role as soon as a new one is picked. Reverts and explains on failure. */
export function MemberRoleSelect({
  organizationId,
  userId,
  name,
  currentRole,
  roles,
}: MemberRoleSelectProps) {
  const router = useRouter();
  const selectId = useId();
  const errorId = useId();
  const [value, setValue] = useState<string>(currentRole);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const options: readonly OrganizationRole[] = roles.some((option) => option === currentRole)
    ? roles
    : [currentRole, ...roles];

  async function handleChange(next: string) {
    const previous = value;
    setValue(next);
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      await changeMemberRole(organizationId, userId, next);
      setSaved(true);
      router.refresh();
    } catch (caught) {
      setValue(previous);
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
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="flex items-center gap-2">
        <Label htmlFor={selectId} className="sr-only">
          Role for {name}
        </Label>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        <select
          id={selectId}
          aria-describedby={error === null ? undefined : errorId}
          aria-invalid={error !== null}
          value={value}
          disabled={pending}
          onChange={(event) => void handleChange(event.target.value)}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
        >
          {options.map((option) => (
            <option key={option} value={option}>
              {roleLabel(option)}
            </option>
          ))}
        </select>
      </div>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {saved ? "Role updated." : ""}
      </p>
      {error === null ? null : (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

"use client";

import { Check, Copy } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { IssuedInvitationDto } from "../infrastructure/invitations-client";

export interface InvitationLinkDialogProps {
  /** The invitation just created or re-issued; `null` keeps the dialog closed. */
  readonly issued: IssuedInvitationDto | null;
  readonly onOpenChange: (open: boolean) => void;
  /** Injected in tests; defaults to the browser clipboard. */
  readonly writeToClipboard?: (text: string) => Promise<void>;
}

type CopyState = "idle" | "copied" | "failed";

function defaultWriteToClipboard(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}

export function formatInvitationExpiry(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Shows a freshly issued invite link with a Copy button. The link is only in this dialog's
 * props: the server stores its hash, so once the dialog closes the link cannot be shown again.
 */
export function InvitationLinkDialog({
  issued,
  onOpenChange,
  writeToClipboard = defaultWriteToClipboard,
}: InvitationLinkDialogProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [copyState, setCopyState] = useState<CopyState>("idle");

  async function handleCopy(url: string) {
    try {
      await writeToClipboard(url);
      setCopyState("copied");
    } catch {
      // Clipboard access can be denied; select the text so the user can copy it by hand.
      inputRef.current?.select();
      setCopyState("failed");
    }
  }

  function handleOpenChange(open: boolean) {
    if (!open) setCopyState("idle");
    onOpenChange(open);
  }

  return (
    <Dialog open={issued !== null} onOpenChange={handleOpenChange}>
      {issued === null ? null : (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invitation link</DialogTitle>
            <DialogDescription>
              Send this link to {issued.invitation.email}. It works once, only for that email
              address, and expires on {formatInvitationExpiry(issued.invitation.expiresAt)}.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor={inputId}>Invite link</Label>
            <div className="flex gap-2">
              <Input
                ref={inputRef}
                id={inputId}
                readOnly
                value={issued.inviteUrl}
                onFocus={(event) => {
                  event.currentTarget.select();
                }}
                className="font-mono text-xs"
              />
              <Button type="button" onClick={() => void handleCopy(issued.inviteUrl)}>
                {copyState === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copyState === "copied" ? "Copied" : "Copy"}
              </Button>
            </div>
            <p role="status" className="min-h-5 text-sm text-muted-foreground">
              {copyState === "copied" ? "Link copied to the clipboard." : null}
              {copyState === "failed"
                ? "Copying failed. The link is selected: copy it by hand."
                : null}
            </p>
          </div>

          <p className="rounded-md border bg-muted px-3 py-2 text-sm">
            <strong className="font-medium">This link is shown only once.</strong> Copy it now. If
            it is lost, use “Re-issue link” to create a new one; the old link then stops working.
          </p>
          {issued.emailDelivery === "sent" ? (
            <p className="text-sm text-muted-foreground">
              We also emailed the invitation to {issued.invitation.email}.
            </p>
          ) : null}
          {issued.emailDelivery === "failed" ? (
            <p className="text-sm text-muted-foreground">
              The invitation email could not be sent. Share the link yourself.
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                handleOpenChange(false);
              }}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}

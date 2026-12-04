"use client";

import { Loader2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

import { INVITATION_TOKEN_PATTERN } from "../domain/invitation";
import {
  InvitationRequestError,
  acceptInvitation,
  type AcceptedInvitationDto,
} from "../infrastructure/invitations-client";

export interface AcceptInvitationPanelProps {
  /** The signed-in user's email, or `null` when nobody is signed in. */
  readonly signedInEmail: string | null;
}

/** Keeps the token across the sign-in/sign-up round trip, for this tab only. */
const STORAGE_KEY = "adnova.invitation-token";
const INVITE_PATH = "/invite";

type TokenState =
  { status: "loading" } | { status: "missing" } | { status: "ready"; token: string };

/**
 * Reads the token from the link's fragment (`/invite#token=…`), which browsers never send to a
 * server, then removes it from the address bar and history. sessionStorage carries it through
 * sign-in. Nothing is sent until the user chooses to accept.
 */
function takeToken(): string | null {
  const fromHash = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (fromHash !== null && INVITATION_TOKEN_PATTERN.test(fromHash)) {
    window.sessionStorage.setItem(STORAGE_KEY, fromHash);
    window.history.replaceState(null, "", window.location.pathname);
    return fromHash;
  }
  const stored = window.sessionStorage.getItem(STORAGE_KEY);
  return stored !== null && INVITATION_TOKEN_PATTERN.test(stored) ? stored : null;
}

export function AcceptInvitationPanel({ signedInEmail }: AcceptInvitationPanelProps) {
  const [tokenState, setTokenState] = useState<TokenState>({ status: "loading" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<AcceptedInvitationDto | null>(null);

  useEffect(() => {
    // The fragment exists only in the browser, so it is read after hydration.
    const token = takeToken();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from browser-only state (URL fragment) after hydration
    setTokenState(token === null ? { status: "missing" } : { status: "ready", token });
  }, []);

  async function handleAccept(token: string) {
    setPending(true);
    setError(null);
    try {
      const result = await acceptInvitation(token);
      window.sessionStorage.removeItem(STORAGE_KEY);
      setAccepted(result);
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

  if (accepted !== null) {
    return (
      <div role="status" className="grid gap-4">
        <p>
          You joined <strong className="font-medium">{accepted.organizationName}</strong>.
        </p>
        <Button asChild>
          <Link href={`/app/team?org=${accepted.organizationId}` as Route}>Go to the team</Link>
        </Button>
      </div>
    );
  }

  if (tokenState.status === "loading") {
    return (
      <p aria-busy="true" className="text-sm text-muted-foreground">
        Checking your invitation link…
      </p>
    );
  }

  if (tokenState.status === "missing") {
    return (
      <p role="alert" className="text-sm">
        This invitation link is incomplete. Open the full link you received, or ask the person who
        invited you for a new one.
      </p>
    );
  }

  if (signedInEmail === null) {
    const next = encodeURIComponent(INVITE_PATH);
    return (
      <div className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          Sign in, or create an account, with the email address the invitation was sent to. You will
          come back here to accept it.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild>
            <Link href={`/sign-in?next=${next}` as Route}>Sign in</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/sign-up?next=${next}` as Route}>Create account</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        You are signed in as{" "}
        <strong className="font-medium text-foreground">{signedInEmail}</strong>. The invitation
        must have been sent to this address.
      </p>
      <Button
        type="button"
        disabled={pending}
        onClick={() => void handleAccept(tokenState.token)}
        className="justify-self-start"
      >
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        Accept invitation
      </Button>
      {error === null ? null : (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

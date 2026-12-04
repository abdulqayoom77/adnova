"use client";

import { Loader2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formText } from "@/lib/forms";
import { routes, safeRedirectPath } from "@/lib/routes";

import { authClient } from "../infrastructure/auth-client";

type Mode = "sign-in" | "sign-up";

const copy = {
  "sign-in": {
    submit: "Sign in",
    pending: "Signing in…",
    switchPrompt: "New to ADNOVA?",
    switchLabel: "Create an account",
    switchHref: routes.signUp,
  },
  "sign-up": {
    submit: "Create account",
    pending: "Creating account…",
    switchPrompt: "Already have an account?",
    switchLabel: "Sign in",
    switchHref: routes.signIn,
  },
} as const;

/** Shared email/password form for sign-in and sign-up. */
export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorId = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const text = copy[mode];

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const email = formText(form, "email");
    const password = formText(form, "password");

    const result =
      mode === "sign-up"
        ? await authClient.signUp.email({ name: formText(form, "name"), email, password })
        : await authClient.signIn.email({ email, password });

    if (result.error) {
      setPending(false);
      setError(
        result.error.message ??
          (mode === "sign-in" ? "Invalid email or password." : "Could not create your account."),
      );
      return;
    }

    // Validated same-site path; the cast narrows a runtime-checked string to a typed route.
    router.replace(safeRedirectPath(searchParams.get("next")) as Route);
    router.refresh();
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="grid gap-5"
      noValidate={false}
      aria-describedby={error === null ? undefined : errorId}
    >
      {mode === "sign-up" ? (
        <div className="grid gap-2">
          <Label htmlFor="name">Full name</Label>
          <Input id="name" name="name" autoComplete="name" required minLength={2} maxLength={80} />
        </div>
      ) : null}

      <div className="grid gap-2">
        <Label htmlFor="email">Work email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
          required
          minLength={mode === "sign-up" ? 10 : undefined}
          maxLength={128}
        />
        {mode === "sign-up" ? (
          <p className="text-xs text-muted-foreground">At least 10 characters.</p>
        ) : null}
      </div>

      {error === null ? null : (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {pending ? text.pending : text.submit}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {text.switchPrompt}{" "}
        <Link
          href={text.switchHref}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {text.switchLabel}
        </Link>
      </p>
    </form>
  );
}

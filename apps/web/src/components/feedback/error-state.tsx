"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

interface ErrorStateProps {
  readonly title?: string;
  readonly description?: string;
  /** Opaque server-side error digest; safe to show and useful for support. */
  readonly digest?: string | undefined;
  readonly onRetry?: () => void;
}

/** Recoverable error UI. Never shows stack traces or internal messages. */
export function ErrorState({
  title = "Something went wrong",
  description = "An unexpected error occurred. Please try again.",
  digest,
  onRetry,
}: ErrorStateProps) {
  return (
    <section
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border px-6 py-14 text-center"
    >
      <AlertTriangle className="mb-4 size-6 text-destructive" aria-hidden />
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>
      {digest === undefined ? null : (
        <p className="mt-3 font-mono text-xs text-muted-foreground">Reference: {digest}</p>
      )}
      {onRetry === undefined ? null : (
        <Button variant="outline" className="mt-6" onClick={onRetry}>
          <RotateCcw aria-hidden />
          Try again
        </Button>
      )}
    </section>
  );
}

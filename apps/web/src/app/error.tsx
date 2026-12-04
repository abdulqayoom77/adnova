"use client";

import { ErrorState } from "@/components/feedback/error-state";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main-content" className="mx-auto flex min-h-dvh max-w-xl items-center px-6">
      <ErrorState digest={error.digest} onRetry={reset} />
    </main>
  );
}

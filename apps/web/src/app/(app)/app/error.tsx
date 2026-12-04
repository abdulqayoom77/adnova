"use client";

import { ErrorState } from "@/components/feedback/error-state";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorState digest={error.digest} onRetry={reset} />;
}

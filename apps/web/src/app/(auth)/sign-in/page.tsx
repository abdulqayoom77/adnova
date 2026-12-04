import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthForm } from "@/modules/auth/client";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-1.5 mb-6 text-sm text-muted-foreground">Sign in to your workspace.</p>
      {/* useSearchParams requires a Suspense boundary for static rendering. */}
      <Suspense>
        <AuthForm mode="sign-in" />
      </Suspense>
    </>
  );
}

"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

import { authClient } from "../infrastructure/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    await authClient.signOut();
    router.replace(routes.signIn);
    router.refresh();
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => void handleSignOut()}
      className="w-full justify-start"
    >
      <LogOut aria-hidden />
      Sign out
    </Button>
  );
}

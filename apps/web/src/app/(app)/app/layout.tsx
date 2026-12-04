import Link from "next/link";
import type { ReactNode } from "react";

import { Logo } from "@/components/brand/logo";
import { AppNav } from "@/components/layout/app-nav";
import { MobileNav } from "@/components/layout/mobile-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { routes } from "@/lib/routes";
import { requireUserForPage } from "@/modules/auth";
import { SignOutButton } from "@/modules/auth/client";

/**
 * Authenticated application shell. The session is verified here against the
 * database on every request — the proxy's cookie check is only an optimisation.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUserForPage(routes.app);

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-sidebar md:flex">
        <div className="flex h-14 items-center border-b px-5">
          <Link href={routes.app} aria-label="ADNOVA overview">
            <Logo />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-5">
          <AppNav />
        </div>
        <div className="border-t p-3">
          <p className="truncate px-3 text-sm font-medium">{user.name}</p>
          <p className="mb-2 truncate px-3 text-xs text-muted-foreground">{user.email}</p>
          <SignOutButton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/80 px-4 backdrop-blur md:px-8">
          <div className="flex items-center gap-2">
            <MobileNav />
            <span className="md:hidden">
              <Logo />
            </span>
          </div>
          <ThemeToggle />
        </header>
        <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

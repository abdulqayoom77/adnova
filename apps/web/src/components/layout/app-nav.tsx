"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

import { appNavigation } from "./navigation";

export function AppNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Application" className="flex flex-col gap-6">
      {appNavigation.map((section) => (
        <div key={section.title}>
          <p className="mb-2 px-3 text-[0.7rem] font-medium tracking-wider text-muted-foreground uppercase">
            {section.title}
          </p>
          <ul className="grid gap-0.5">
            {section.items.map(({ label, icon: Icon, href }) => {
              const itemClass =
                "flex h-8 items-center gap-2.5 rounded-md px-3 text-sm transition-colors";
              if (href === undefined) {
                return (
                  <li key={label}>
                    <span
                      aria-disabled="true"
                      className={cn(itemClass, "cursor-default text-muted-foreground/70")}
                    >
                      <Icon className="size-4" aria-hidden />
                      {label}
                      <span className="ml-auto rounded border px-1.5 text-[0.65rem]">Soon</span>
                    </span>
                  </li>
                );
              }
              const active = pathname === href;
              return (
                <li key={label}>
                  <Link
                    href={href}
                    {...(onNavigate === undefined ? {} : { onClick: onNavigate })}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      itemClass,
                      active
                        ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/60",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

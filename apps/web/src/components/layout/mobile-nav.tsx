"use client";

import { Menu, X } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";

import { AppNav } from "./app-nav";

/** Collapsible navigation for viewports where the sidebar is hidden. */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="md:hidden">
      <Button
        variant="ghost"
        size="icon"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close navigation" : "Open navigation"}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        {open ? <X aria-hidden /> : <Menu aria-hidden />}
      </Button>
      {open ? (
        <div
          id={panelId}
          className="fixed inset-x-0 top-14 bottom-0 z-40 overflow-y-auto border-t bg-background p-4"
        >
          <AppNav
            onNavigate={() => {
              setOpen(false);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

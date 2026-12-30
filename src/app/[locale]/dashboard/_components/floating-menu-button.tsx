"use client";

import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSidebar } from "./sidebar-provider";

export function FloatingMenuButton() {
  const { isOpen, toggle } = useSidebar();

  return (
    <div className="sticky top-0 z-30 flex h-14 items-center border-b bg-background px-4 lg:hidden">
      <Button
        id="sidebar-toggle"
        type="button"
        size="icon"
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls="dashboard-sidebar"
      >
        <Menu className="size-5" />
        <span className="sr-only">Toggle sidebar</span>
      </Button>
    </div>
  );
}

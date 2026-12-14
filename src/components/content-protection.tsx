"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const editorial = "[data-protected-copy]";
const interactive = "a:not(:has(img)), button:not(:has(img)), input, textarea, select, [contenteditable], [role='textbox'], [data-allow-copy]";

export function ContentProtection() {
  const isBooking = usePathname().split("/")[2] === "bookings";

  useEffect(() => {
    if (isBooking) return;
    function protectedImage(target: Element) {
      return target.matches("main img, [data-protected-copy] img, .yarl__slide_image") &&
        !target.closest("[data-allow-copy], form");
    }

    function handleContextMenu(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (protectedImage(target) || (target.closest(editorial) && !target.closest(interactive))) {
        event.preventDefault();
      }
    }

    function handleDrag(event: DragEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const image = target.matches("img") ? target : target.closest("a")?.querySelector("img");
      if (image && protectedImage(image)) event.preventDefault();
    }

    function handleCopy(event: ClipboardEvent) {
      const target = event.target;
      if (target instanceof Element) {
        if (target.closest(interactive)) return;
        if (target.closest(editorial)) {
          event.preventDefault();
          return;
        }
      }
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) return;
      const start = selection.anchorNode?.parentElement;
      const end = selection.focusNode?.parentElement;
      if (start && end && start.closest(editorial) && end.closest(editorial) &&
        !start.closest(interactive) && !end.closest(interactive)) {
        event.preventDefault();
      }
    }

    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("dragstart", handleDrag);
    document.addEventListener("copy", handleCopy);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("dragstart", handleDrag);
      document.removeEventListener("copy", handleCopy);
    };
  }, [isBooking]);

  return isBooking ? null : <span hidden data-public-content-protection />;
}

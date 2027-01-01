"use client";

import React, { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Calendar } from "lucide-react";
import {
  getFloatingReserveLabel,
  hasBookingModalOpener,
  openRegisteredBookingModal,
  subscribeBookingModalAvailability,
} from "@/lib/floating-booking-bridge";

const TRIP_DETAIL_PATH_RE = /^\/(?:en|ru|de)\/trips\/[^/]+\/?$/;

export function FloatingReserveButton({ locale }: { locale: string }) {
  const pathname = usePathname();
  const label = getFloatingReserveLabel(locale);
  const available = useSyncExternalStore(
    subscribeBookingModalAvailability,
    hasBookingModalOpener,
    () => false,
  );

  if (!label || !available || !pathname || !TRIP_DETAIL_PATH_RE.test(pathname)) {
    return null;
  }

  return (
    <button
      type="button"
      data-floating-reserve-button
      aria-label={label}
      onClick={() => {
        openRegisteredBookingModal();
      }}
      className="flex w-9 flex-col items-center justify-center gap-2 rounded-xl bg-[#EA8C14] px-1 py-2.5 text-black shadow-md transition-colors hover:bg-[#D97D0C] active:bg-[#C97208] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-11 sm:py-3.5"
    >
      <span
        className={`select-none whitespace-nowrap font-bold leading-none tracking-[0.01em] text-black ${
          locale === "ru"
            ? "text-[11px] sm:text-[12px]"
            : "text-[12px] sm:text-[13px]"
        }`}
        style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
      >
        {label}
      </span>
      <Calendar
        className="h-4 w-4 shrink-0 text-black sm:h-[18px] sm:w-[18px]"
        strokeWidth={2.2}
        aria-hidden="true"
      />
    </button>
  );
}

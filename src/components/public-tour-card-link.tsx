"use client";

import { Link } from "@/i18n/routing";

/** Stretched, accessible trip link that leaves card controls independently usable. */
export function PublicTourCardLink({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="public-tour-card-link"
      aria-label={label}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
    >
      <span className="sr-only">{label}</span>
    </Link>
  );
}

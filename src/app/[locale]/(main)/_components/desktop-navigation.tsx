"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/routing";
import { privateToursEnabled, privateTourLabels } from "@/lib/private-tours";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { CountryDestinationLinks, countryMenuLabel, type CountryDestinationGroup } from "./country-destination-links";

export default function DesktopNavigation({
  groups, showPrivateTours,
}: {
  groups: CountryDestinationGroup[];
  showPrivateTours: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations("General.header");
  const labels = privateTourLabels(locale);
  const menu = useRef<HTMLDetailsElement>(null);

  const closeMenu = () => {
    if (menu.current) menu.current.open = false;
  };

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) closeMenu();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !menu.current?.open) return;
      if (menu.current.contains(document.activeElement)) menu.current.querySelector("summary")?.focus();
      closeMenu();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return (
    <div className="hidden items-center gap-2 md:flex">
      <Button asChild className="px-2 lg:px-4"><Link href="/destinations" onClick={closeMenu}>{labels.excursions}</Link></Button>
      <details className="relative" ref={menu}>
        <summary className={cn(buttonVariants(), "h-9 cursor-pointer list-none px-2 lg:px-4 [&::-webkit-details-marker]:hidden")}>
          {countryMenuLabel(locale)} <ChevronDown className="size-4" />
        </summary>
        <div className="absolute left-0 top-full z-50 mt-1 max-h-80 min-w-56 max-w-80 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
          <CountryDestinationLinks groups={groups} onNavigate={closeMenu} />
        </div>
      </details>
      {showPrivateTours && <Button asChild className="px-2 lg:px-4"><Link href="/private-tours" onClick={closeMenu}>{labels.privateTours}</Link></Button>}
      {!privateToursEnabled && (
        <>
          <Button asChild className="px-2 lg:px-4"><Link href="/trips">{t("trip")}</Link></Button>
          <Button asChild className="px-2 lg:px-4"><Link href="/blog">{t("blog")}</Link></Button>
        </>
      )}
    </div>
  );
}

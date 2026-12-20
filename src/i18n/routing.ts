import { createNavigation } from "next-intl/navigation";
import { defineRouting } from "next-intl/routing";

export const publicLocales = ["en", "ru", "de"] as const;

export const routing = defineRouting({
  locales: ["en", "ru", "tr", "de"],
  defaultLocale: "en",
  alternateLinks: false,
});

export const { Link, redirect, usePathname, useRouter } =
  createNavigation(routing);

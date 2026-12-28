import { env } from "@/env";
import { publicLocales, routing } from "@/i18n/routing";

export type AppLocale = (typeof publicLocales)[number];

export const SITE_URL = (
  env.NEXT_PUBLIC_APP_URL || "https://karimtor.com"
).replace(/\/$/, "");

export function localizedUrl(locale: string, path: string) {
  return `${SITE_URL}/${locale}${path}`;
}

/**
 * path: path without the locale prefix, starting with "/" ("" for the home page).
 * available: locales that have real content (all of them by default).
 */
export function buildAlternates(
  path: string,
  locale: string,
  available: readonly AppLocale[] = publicLocales,
) {
  const languages: Record<string, string> = {};
  for (const l of available) languages[l] = localizedUrl(l, path);
  if (available.some((locale) => locale === routing.defaultLocale)) {
    languages["x-default"] = localizedUrl(routing.defaultLocale, path);
  }
  return { canonical: localizedUrl(locale, path), languages };
}

/** German is added only after its content eligibility check. Turkish remains dashboard-only. */
export function availableLocales(_trValue: string | null | undefined): AppLocale[] {
  return ["en", "ru"];
}

export function withGermanLocale(locales: readonly AppLocale[], german: boolean): AppLocale[] {
  return german ? [...locales.filter((locale) => locale !== "de"), "de"] : locales.filter((locale) => locale !== "de");
}

export function localizedSeo(path: string, locale: string, locales: readonly AppLocale[], german: boolean) {
  const available = withGermanLocale(locales, german);
  return {
    alternates: buildAlternates(path, locale, available),
    ...(locale === "de" && !german ? { robots: { index: false, follow: true } } : {}),
  };
}

export function destinationSeoMetadata(
  path: string,
  locale: string,
  locales: readonly AppLocale[],
  german: boolean,
  hasPublishedTours: boolean,
) {
  if (!hasPublishedTours || (locale === "de" && !german)) {
    return {
      alternates: { canonical: localizedUrl(locale, path) },
      robots: { index: false, follow: true },
    };
  }

  return localizedSeo(path, locale, locales, german);
}

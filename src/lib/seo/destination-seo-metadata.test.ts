import assert from "node:assert/strict";
import test from "node:test";
import { destinationSeoMetadata, localizedUrl } from "./alternates";

const path = "/destinations/batumi-day-tours";
const locales = ["en", "ru"] as const;
const noindex = { index: false, follow: true };

test("empty destinations retain their localized canonical without hreflang", () => {
  for (const locale of ["en", "ru", "de"]) {
    assert.deepEqual(destinationSeoMetadata(path, locale, locales, true, false), {
      alternates: { canonical: localizedUrl(locale, path) },
      robots: noindex,
    });
  }
});

test("an eligible published tour restores all eligible hreflang entries", () => {
  const metadata = destinationSeoMetadata(path, "de", locales, true, true);

  assert.deepEqual(metadata, {
    alternates: {
      canonical: localizedUrl("de", path),
      languages: {
        en: localizedUrl("en", path),
        ru: localizedUrl("ru", path),
        de: localizedUrl("de", path),
        "x-default": localizedUrl("en", path),
      },
    },
  });
});

test("ineligible German content has no hreflang and is omitted from other locales", () => {
  assert.deepEqual(destinationSeoMetadata(path, "de", locales, false, true), {
    alternates: { canonical: localizedUrl("de", path) },
    robots: noindex,
  });

  assert.deepEqual(destinationSeoMetadata(path, "ru", locales, false, true), {
    alternates: {
      canonical: localizedUrl("ru", path),
      languages: {
        en: localizedUrl("en", path),
        ru: localizedUrl("ru", path),
        "x-default": localizedUrl("en", path),
      },
    },
  });
});

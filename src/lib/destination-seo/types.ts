export type SeoLocale = "en" | "ru" | "tr" | "de";

/** One value per locale. A missing locale means "no custom content yet": the page falls back to its generic template. */
export type Localized<T> = Partial<Record<SeoLocale, T>>;

/**
 * Rich text: plain text with inline links written as `[label](trip:<slug>)`
 * (or `[label](/path)` for any other internal path, without the locale prefix).
 * Links are rendered with the locale-aware Link, so they always get /en/, /ru/ or /tr/.
 */
export type RichText = string;

export type FaqEntry = {
  question: string;
  answer: RichText;
};

export type DestinationSeoConfig = {
  slug: string;
  /** Locales this config applies to. Omitted = all. Other locales keep the generic page (JSON-LD and trip order included). */
  locales?: readonly SeoLocale[];

  meta?: Localized<{ title: string; description: string; h1: string }>;

  breadcrumbLabel?: Localized<string>;

  season?: {
    lowSeason: boolean;
    notice?: Localized<string>;
    chips?: { slug: string; label: Localized<string> }[];
    tripPageNotice?: Localized<string>;
    lastTripTypes?: string[];
  };

  intro?: Localized<{ lead: RichText; body: RichText[] }>;

  faq?: Localized<{ title: string; items: FaqEntry[] }>;

  trips?: {
    /** Locales these trip rules apply to. Omitted = all the locales of the config. */
    locales?: readonly SeoLocale[];
    priority?: string[];
    off?: string[];
    hidden?: string[];
    /** Trips moved to the end of the "Recommended" order (before off-season trips). No badge. */
    last?: string[];
  };
};

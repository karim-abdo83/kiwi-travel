import type { FaqEntry, RichText } from "@/lib/destination-seo/types";

/** SEO content of one trip page in one language. `{price}` is the price on the tour card. Write it only as "от {price}": the phrase is dropped for tours on request. */
export type TripSeoContent = {
  title: string;
  description: string;
  h1: string;
  /** Rich text: `[label](trip:<slug>)` links, blank lines split paragraphs. */
  about: RichText;
  faq: FaqEntry[];
  /** Trips of the same destination. */
  related: { slug: string; label: string }[];
};

/** Trip slug → content. */
export type TripSeoMap = Record<string, TripSeoContent>;

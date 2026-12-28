import type { FaqEntry, RichText } from "@/lib/destination-seo/types";

/** SEO content of one trip page in one language. `{price}` is replaced with the advertised price of the trip. */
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

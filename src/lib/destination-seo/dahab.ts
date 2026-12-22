import type { DestinationSeoConfig } from "./types";

/**
 * Dahab. RU meta and trip order. Intro and FAQ live in the generic content (introduction.tsx), like Sharm.
 * `{year}` in the title is replaced with the current year when the page renders.
 */
export const dahab: DestinationSeoConfig = {
  slug: "dahab-day-tours",
  locales: ["ru"],

  meta: {
    ru: {
      title: "Экскурсии из Дахаба — цены {year} | Karim Tour",
      description:
        "Экскурсии из Дахаба с русским гидом: гора Моисея, Петра, Цветной каньон, Голубая дыра, Каир и Луксор. Цены от $20, трансфер из отеля.",
      h1: "Экскурсии и туры из Дахаба",
    },
  },

  trips: {
    priority: [
      "mosess-mount-from-dahab",
      "petra-jordan-day-trip-from-dahab",
      "the-monastery-of-st-catherine-and-the-city-of-dahab-from-dahab",
      "excursion-colors-of-sinai-from-dahab",
      "dahab-4-in-1-from-dahab",
      "quad-bike-adventure-from-dahab",
      "white-island-ras-mohamed-boat-trip-from-dahab",
      "cairo-by-flight-over-day-from-dahab",
      "luxor-day-tour-by-plane-from-dahab",
      "dahab-private-vip-quad-safari-blue-hole-snorkeling",
    ],
    // A Sharm trip shown in Dahab through its pickup areas.
    last: ["vip-private-boat-sharm"],
  },
};

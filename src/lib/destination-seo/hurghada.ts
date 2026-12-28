import type { DestinationSeoConfig } from "./types";

/**
 * Hurghada. RU and EN meta (EN is also the Google Ads landing page for English-speaking tourists).
 * Intro and FAQ still come from the generic content (introduction.tsx).
 */
export const hurghada: DestinationSeoConfig = {
  slug: "hurghada-day-tours",

  meta: {
    ru: {
      title: "Экскурсии из Хургады — цены {year} | Karim Tour",
      description:
        "Экскурсии из Хургады: Луксор, Каир и пирамиды Гизы, остров Парадайз, Оранж Бей, сафари и квадроциклы. Трансфер из отеля, оплата в день тура.",
      h1: "Экскурсии в Хургаде",
    },
    en: {
      title: "Hurghada Excursions & Day Tours {year} | Karim Tour",
      description:
        "Hurghada day tours: Luxor, Cairo and the Pyramids of Giza, Paradise Island, Orange Bay, desert safari and quad biking. Hotel pickup, pay on the day.",
      h1: "Hurghada Day Tours & Excursions",
    },
  },

  trips: {
    locales: ["ru"],
    priority: [
      "paradise-island-hula-hula-beach-from-hurghada",
      "orange-bay-island-tour-from-hurghada",
      "luxor-overday-from-hurghada",
      "cairo-grand-museum-pyramids-tour-from-hurghada",
      "cairo-by-bus-overday-from-hurghada",
      "cairo-by-flight-over-day-from-hurghada",
      "quad-safari-in-hurghada",
      "super-safari-in-hurghada",
      "luxor-overday-from-hurghada-mini-group",
      "family-safari-tour-in-hurghada",
    ],
  },
};

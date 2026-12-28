import type { DestinationSeoConfig } from "./types";

/**
 * Sharm el Sheikh. RU meta and trip order only for now: intro and FAQ still come from the generic content
 * (introduction.tsx). Unhyphenated "Шарм эль Шейх": ~900 Wordstat searches vs ~60 hyphenated.
 */
export const sharm: DestinationSeoConfig = {
  slug: "sharm-el-sheikh-day-tours",

  meta: {
    ru: {
      title: "Экскурсии из Шарм эль Шейха — цены {year} | Karim Tour",
      description:
        "Экскурсии из Шарм эль Шейха: Каир и пирамиды Гизы, Петра, Рас-Мохаммед, сафари и морские прогулки. Трансфер из отеля, оплата в день тура.",
      h1: "Экскурсии в Шарм эль Шейхе",
    },
  },

  trips: {
    locales: ["ru"],
    priority: [
      "cairo-by-flight-over-day-from-sharm",
      "petra-jordan-day-trip-from-sharm",
      "white-island-and-ras-mohamed-boat-tour",
      "national-park-ras-mohamed-from-sharm",
      "egypt-sinai-colored-canyon-blue-hole-safari",
      "quad-bike-safari-sharm-el-sheikh",
      "sharm-el-sheikh-desert-buggy-safari",
      "cairo-flight-from-sharm-pyramids-and-grand-museum",
      "mosess-mount-from-sharm",
      "monastery-of-st-catherine",
    ],
  },
};

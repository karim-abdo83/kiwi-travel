import type { DestinationSeoConfig } from "./types";

/**
 * Sharm el Sheikh. RU meta only for now: intro and FAQ still come from the generic content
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
};

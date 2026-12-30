import type {
  DynamicPricing,
  MarketPricing,
  PricingTicket,
} from "../../src/lib/dynamic-pricing";

const names = (ru: string, en: string, de: string) => ({ ru, en, de });
const ticket = (
  id: number,
  labels: PricingTicket["labels"],
  price: number,
  settings: Partial<PricingTicket> = {},
): PricingTicket => ({
  id: `e1829a8a-d9d0-420a-8000-${String(id).padStart(12, "0")}`,
  labels,
  method: "person",
  price,
  ...settings,
});

function pricing(
  mode: MarketPricing["mode"],
  ru: PricingTicket[],
  enDe: PricingTicket[],
  advertised = 0,
): DynamicPricing {
  return {
    quoteOnly: false,
    ru: { mode, tickets: ru, advertisedId: ru[advertised]!.id },
    enDe: { mode, tickets: enDe, advertisedId: enDe[advertised]!.id },
  };
}

const group = (
  price: number,
  childPrice: number,
  infantPrice: number,
  original: number,
) => [
  ticket(1, names("Взрослый", "Adult", "Erwachsene"), price, {
    minAge: 12,
    original,
  }),
  ticket(2, names("Ребёнок", "Child", "Kind"), childPrice, {
    minAge: 4,
    maxAge: 11,
    restricted: true,
  }),
  ticket(
    3,
    names("Младенец с местом", "Infant with seat", "Kleinkind mit Sitzplatz"),
    infantPrice,
    { maxAge: 3, restricted: true },
  ),
  ticket(
    4,
    names(
      "Младенец без места",
      "Infant without seat",
      "Kleinkind ohne Sitzplatz",
    ),
    0,
    { maxAge: 3, seatsPerTraveler: 0, restricted: true },
  ),
];

const cairo = (rates: number[], original: number) =>
  rates.map((price, index) => {
    const size = index + 1;
    return ticket(
      10 + index,
      names(
        `Каир · ${size} чел.`,
        `Cairo · ${size} travelers`,
        `Kairo · ${size} Teilnehmer`,
      ),
      price,
      {
        minParticipants: size,
        maxParticipants: size,
        original: size === 2 ? original : undefined,
      },
    );
  });

const vehicles = (quad: number, buggy: number) => [
  ticket(20, names("Квадроцикл", "Quad bike", "Quad"), quad, {
    method: "unit",
    unitCapacity: 2,
  }),
  ticket(21, names("Багги", "Buggy", "Buggy"), buggy, {
    method: "unit",
    unitCapacity: 4,
  }),
];

const yacht = (rate: number, one: number, two: number) => {
  const base = ticket(
    30,
    names("Прогулка на яхте", "Yacht trip", "Yachtausflug"),
    rate,
  );
  return [
    base,
    ticket(31, names("Одно погружение", "One dive", "Ein Tauchgang"), one, {
      method: "supplement",
      requiredBase: base.id,
      exclusiveGroup: "dives",
    }),
    ticket(32, names("Два погружения", "Two dives", "Zwei Tauchgänge"), two, {
      method: "supplement",
      requiredBase: base.id,
      exclusiveGroup: "dives",
    }),
  ];
};

const diving = (shore: number, boat: number, privateBoat: number) => [
  ticket(
    40,
    names(
      "Дахаб · с берега",
      "Dahab · shore diving",
      "Dahab · Tauchen vom Ufer",
    ),
    shore,
  ),
  ticket(
    41,
    names("Шарм · с лодки", "Sharm · boat diving", "Sharm · Tauchen vom Boot"),
    boat,
  ),
  ticket(
    42,
    names("Частная лодка", "Private boat", "Privates Boot"),
    privateBoat,
    { method: "group", maxParticipants: 6 },
  ),
];

const fixed = (base: number, additionalPrice: number, maximum: number) => [
  ticket(50, names("Частная группа", "Private group", "Private Gruppe"), base, {
    method: "group",
    included: 2,
    additionalPrice,
    maxParticipants: maximum,
  }),
];

export const scenarios = {
  group: {
    titles: names(
      "Групповая экскурсия",
      "Standard group tour",
      "Standard-Gruppentour",
    ),
    config: pricing("combine", group(70, 40, 20, 90), group(65, 36, 17, 82)),
  },
  cairo: {
    titles: names("Индивидуальный Каир", "Private Cairo", "Privattour Kairo"),
    config: pricing(
      "automatic",
      cairo([180, 100, 80, 70], 125),
      cairo([170, 93, 76, 66], 115),
      1,
    ),
    private: true,
  },
  vehicles: {
    titles: names(
      "Квадроциклы и багги",
      "Quad bikes and buggies",
      "Quads und Buggys",
    ),
    config: pricing("combine", vehicles(25, 45), vehicles(23, 42)),
  },
  yacht: {
    titles: names("Яхта и дайвинг", "Yacht and diving", "Yacht und Tauchen"),
    config: pricing("combine", yacht(30, 10, 20), yacht(28, 8, 16)),
  },
  diving: {
    titles: names("Программы дайвинга", "Diving programs", "Tauchprogramme"),
    config: pricing("alternative", diving(55, 75, 220), diving(49, 68, 199), 1),
  },
  package: {
    titles: names(
      "Групповой пакет",
      "Fixed group package",
      "Festes Gruppenpaket",
    ),
    config: pricing("combine", fixed(200, 50, 6), fixed(188, 42, 6)),
    private: true,
  },
  cairoPackage: {
    titles: names(
      "Каир · базовая цена и доплата",
      "Cairo · base plus additional travelers",
      "Kairo · Grundpreis plus weitere Teilnehmer",
    ),
    config: pricing(
      "automatic",
      [
        cairo([180], 125)[0]!,
        ...fixed(200, 40, 4).map((base) => ({ ...base, minParticipants: 2 })),
      ],
      [
        cairo([170], 115)[0]!,
        ...fixed(188, 35, 4).map((base) => ({ ...base, minParticipants: 2 })),
      ],
      1,
    ),
    private: true,
  },
  quote: {
    titles: names("Тур по запросу", "Price on Request", "Preis auf Anfrage"),
    config: {
      quoteOnly: true,
      ru: { mode: "combine", tickets: [] },
      enDe: { mode: "combine", tickets: [] },
    } satisfies DynamicPricing,
  },
};

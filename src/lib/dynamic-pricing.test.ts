import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activationIssues,
  advertisedPrices,
  advertisedTicket,
  quoteDynamic,
  type DynamicSelection,
  type PricingTicket,
} from "./dynamic-pricing";
import { advertisedDetails } from "./dynamic-pricing-labels";
import { scenarios } from "../../scripts/pricing-preview/scenarios";
import { activatePricing, changePricing } from "@/server/api/dynamic-pricing";
import { resolveBookingPricing } from "@/server/api/booking-pricing";
import { resolveCardPrice } from "./group-card-price";
import {
  buildBookingTelegramMessage,
  resolveTelegramTarget,
} from "@/server/api/booking-telegram";

const line = (
  ticket: PricingTicket,
  quantity: number,
  extra: Partial<DynamicSelection["lines"][number]> = {},
) => ({ ticketId: ticket.id, quantity, ...extra });

test("all fixture configurations activate with independent RU and EN/DE markets", () => {
  for (const { config } of Object.values(scenarios))
    assert.deepEqual(activationIssues(config), []);
  const broken = structuredClone(scenarios.group.config);
  broken.enDe.tickets[0]!.labels.de = "";
  assert.throws(() => activatePricing(broken), /German/);
  broken.enDe.advertisedId = broken.enDe.tickets[1]!.id;
  assert.match(activationIssues(broken).join(" "), /general-admission/);
  broken.ru.advertisedId = broken.ru.tickets[3]!.id;
  assert.equal(advertisedTicket(broken.ru, "ru"), null);
});

test("A · group tickets price and count travelers and seats separately without mandatory individual ages", () => {
  const { ru } = scenarios.group.config;
  const [adult, child, seated, noSeat] = ru.tickets as [
    PricingTicket,
    PricingTicket,
    PricingTicket,
    PricingTicket,
  ];
  const lines = [
    line(adult, 2),
    line(child, 2),
    line(seated, 1),
    line(noSeat, 1),
  ];
  const quote = quoteDynamic(ru, { lines }, "ru");
  assert.deepEqual(
    [quote?.totalPriceInCents, quote?.people, quote?.seats],
    [24000, 6, 5],
  );
  const singleAdult = quoteDynamic(ru, { lines: [line(adult, 1)] }, "ru");
  assert.deepEqual(
    [singleAdult?.totalPriceInCents, singleAdult?.people, singleAdult?.seats],
    [7000, 1, 1],
  );
  assert.equal(quoteDynamic(ru, { lines: [line(child, 2)] }, "ru"), null);
  assert.equal(quoteDynamic(ru, { lines: [line(noSeat, 1)] }, "ru"), null);
  assert.equal(
    quoteDynamic(ru, { lines: [line(child, 1, { ages: [20] })] }, "ru"),
    null,
  );
});

test("B · automatic Cairo tiers do not override the starred two-person price", () => {
  const { ru, enDe } = scenarios.cairo.config;
  assert.deepEqual(
    [1, 2, 3, 4].map(
      (participants) =>
        quoteDynamic(ru, { lines: [], participants }, "ru")?.totalPriceInCents,
    ),
    [18000, 20000, 24000, 28000],
  );
  assert.equal(quoteDynamic(ru, { lines: [], participants: 5 }, "ru"), null);
  const price = advertisedTicket(ru, "ru");
  assert.deepEqual(
    [price?.cents, price?.originalCents, price?.participants, price?.currency],
    [10000, 12500, 2, "USD"],
  );
  assert.match(advertisedDetails(price!, "en"), /2 travelers required/);
  assert.equal(advertisedTicket(enDe, "enDe")?.cents, 9300);
  const packagePlan = scenarios.cairoPackage.config.ru;
  assert.deepEqual(
    [1, 2, 3, 4].map(
      (participants) =>
        quoteDynamic(packagePlan, { lines: [], participants }, "ru")
          ?.totalPriceInCents,
    ),
    [18000, 20000, 24000, 28000],
  );
  const overlap = structuredClone(scenarios.cairo.config);
  overlap.ru.tickets[2]!.minParticipants = 2;
  assert.match(activationIssues(overlap).join(" "), /ranges must be distinct/);
});

test("C · two vehicles cost $50 with two, three or four travelers", () => {
  const { ru } = scenarios.vehicles.config;
  const quad = ru.tickets[0]!;
  for (const travelers of [2, 3, 4]) {
    const quote = quoteDynamic(
      ru,
      { lines: [line(quad, 2, { travelers })] },
      "ru",
    );
    assert.deepEqual(
      [quote?.totalPriceInCents, quote?.people],
      [5000, travelers],
    );
  }
  assert.equal(
    quoteDynamic(ru, { lines: [line(quad, 2, { travelers: 5 })] }, "ru"),
    null,
  );
  assert.equal(
    quoteDynamic(ru, { lines: [line(quad, 2, { travelers: 1 })] }, "ru"),
    null,
  );
});

test("D · add-ons are priced per assigned guest and conflicting or standalone choices fail", () => {
  const { ru } = scenarios.yacht.config;
  const [base, one, two] = ru.tickets as [
    PricingTicket,
    PricingTicket,
    PricingTicket,
  ];
  const baseLine = line(base, 2);
  const addOne = line(one, 1, { guests: [0] });
  const addTwo = line(two, 1, { guests: [1] });
  const quote = quoteDynamic(ru, { lines: [baseLine, addOne, addTwo] }, "ru");
  assert.deepEqual(
    [quote?.totalPriceInCents, quote?.people, quote?.seats],
    [9000, 2, 2],
  );
  assert.deepEqual(
    quote?.items.map((item) => item.guests),
    [undefined, [1], [2]],
  );
  assert.equal(quoteDynamic(ru, { lines: [addOne] }, "ru"), null);
  assert.equal(
    quoteDynamic(
      ru,
      { lines: [baseLine, addOne, line(two, 1, { guests: [0] })] },
      "ru",
    ),
    null,
  );
  assert.equal(
    quoteDynamic(
      ru,
      { lines: [baseLine, line(one, 2, { guests: [0, 0] })] },
      "ru",
    ),
    null,
  );
  assert.equal(advertisedTicket({ ...ru, advertisedId: two.id }, "ru"), null);
});

test("E · choose one custom diving program in English or German at the same EUR price", () => {
  const { enDe } = scenarios.diving.config;
  const selection = { lines: [line(enDe.tickets[2]!, 1, { travelers: 5 })] };
  const german = quoteDynamic(enDe, selection, "de");
  const english = quoteDynamic(enDe, selection, "en");
  assert.deepEqual(
    [german?.currency, german?.totalPriceInCents, english?.totalPriceInCents],
    ["EUR", 19900, 19900],
  );
  assert.notEqual(german?.items[0]?.label, english?.items[0]?.label);
  assert.equal(
    quoteDynamic(
      enDe,
      { lines: [...selection.lines, line(enDe.tickets[0]!, 1)] },
      "en",
    ),
    null,
  );
});

const legacy = {
  legacyPricingSaved: true,
  pricingSystem: "legacy" as const,
  dynamicPricing: null,
  dynamicPricingDraft: null,
  dynamicAdvertised: null,
  pricingRevision: null,
  adultTripPriceInCents: 6200,
  childTripPriceInCents: 2000,
  englishAdultTripPriceInCents: 5500,
  serviceFormat: "private" as const,
  manualQuote: false,
  isVip: false,
  partyPricesInCents: [],
  ticketPricing: null,
  isAvailable: true,
};
const customer = {
  name: "Test Buyer",
  phone: "+201003000001",
  adultsCount: 1,
  childrenCount: 0,
  infantsCount: 0,
  date: "2027-02-01",
};

test("F · fixed group package enforces capacity and pickup is charged once per group", () => {
  const config = scenarios.package.config;
  const state = activatePricing(config);
  const selection = {
    lines: [line(config.enDe.tickets[0]!, 1, { travelers: 4 })],
  };
  const input = {
    ...customer,
    bookingLocale: "de" as const,
    dynamicSelection: selection,
    pricingRevision: state.pricingRevision!,
    expectedTicketTotal: { currency: "EUR" as const, cents: 27200 },
    pickupDestinationId: 12,
    expectedPickupTotal: { currency: "EUR" as const, cents: 28400 },
  };
  const options = [
    { destinationId: 12, label: "Marina", usdCents: 1500, eurCents: 1200 },
  ];
  const price = resolveBookingPricing(
    { ...legacy, ...state },
    input,
    "en",
    options,
  );
  assert.deepEqual(
    [
      price.totalPriceInCents,
      price.bookingCurrency,
      price.ticketPeople,
      price.pickupSnapshot?.feeInCents,
    ],
    [28400, "EUR", 4, 1200],
  );
  assert.equal(
    quoteDynamic(
      config.enDe,
      { lines: [line(config.enDe.tickets[0]!, 1, { travelers: 7 })] },
      "de",
    ),
    null,
  );
  assert.throws(
    () =>
      resolveBookingPricing(
        { ...legacy, ...state },
        { ...input, bookingLocale: "ru" },
        "de",
        options,
      ),
    /prices have changed/,
  );
  assert.throws(
    () =>
      resolveBookingPricing(
        { ...legacy, ...activatePricing(config) },
        input,
        "de",
        options,
      ),
    /prices have changed/,
  );
  assert.throws(
    () =>
      resolveBookingPricing(
        { ...legacy, ...state },
        { ...input, expectedPickupTotal: undefined },
        "de",
        options,
      ),
    /pickup or booking price/,
  );
  assert.deepEqual(
    price.dynamicSnapshot?.items.map(({ label, quantity }) => [
      label,
      quantity,
    ]),
    [["Private Gruppe", 1]],
  );
});

test("draft, activation and restore switch pricing without changing saved legacy values", () => {
  const config = scenarios.group.config;
  const withDraft = {
    ...legacy,
    ...changePricing(legacy, { action: "draft", pricing: config }),
  };
  assert.equal(
    resolveBookingPricing(withDraft, customer, "ru").totalPriceInCents,
    6200,
  );
  const active = {
    ...withDraft,
    ...changePricing(withDraft, { action: "activate", pricing: config }),
  };
  const card = resolveCardPrice(active, "de");
  assert.deepEqual(card.kind === "price" ? [card.cents, card.currency] : null, [
    6500,
    "EUR",
  ]);
  assert.equal(resolveCardPrice(active, "tr").kind, "quote");
  assert.throws(
    () => resolveBookingPricing(active, customer, "ru"),
    /prices have changed/,
  );
  const restored = {
    ...active,
    ...changePricing(active, { action: "restore" }),
  };
  assert.equal(
    resolveBookingPricing(restored, customer, "en").totalPriceInCents,
    5500,
  );
  assert.deepEqual(restored.dynamicPricingDraft, config);
  assert.equal(restored.dynamicPricing, null);
  assert.equal(legacy.isAvailable, restored.isAvailable);
});

test("quote-only, unpublished and wrong-market V2 orders cannot use legacy pricing", () => {
  const state = activatePricing(scenarios.quote.config);
  assert.equal(advertisedPrices(scenarios.quote.config), null);
  assert.equal(resolveCardPrice({ ...legacy, ...state }, "en").kind, "quote");
  assert.throws(
    () => resolveBookingPricing({ ...legacy, ...state }, customer, "en"),
    /unavailable/,
  );
  const bookable = { ...legacy, ...activatePricing(scenarios.cairo.config) };
  assert.throws(
    () => resolveBookingPricing(bookable, customer, "tr"),
    /unavailable/,
  );
  assert.throws(
    () =>
      resolveBookingPricing(
        { ...bookable, isAvailable: false },
        customer,
        "en",
      ),
    /unavailable/,
  );
});

test("Telegram uses snapshot totals, seats and add-ons with the existing RU/International split", () => {
  const { ru } = scenarios.yacht.config;
  const quote = quoteDynamic(
    ru,
    {
      lines: [
        line(ru.tickets[0]!, 2),
        line(ru.tickets[1]!, 1, { guests: [0] }),
        line(ru.tickets[2]!, 1, { guests: [1] }),
      ],
    },
    "ru",
  )!;
  const message = buildBookingTelegramMessage({
    ...customer,
    locale: "ru",
    bookingId: 1,
    tripId: 1,
    tripSlug: "yacht",
    tripTitleRu: "Яхта",
    tripTitleEn: "Yacht",
    customerName: customer.name,
    customerPhone: customer.phone,
    customerEmail: "test@example.test",
    bookingDate: customer.date,
    currency: quote.currency,
    totalPriceInCents: quote.totalPriceInCents,
    tickets: quote,
    appUrl: "http://127.0.0.1:3091",
  });
  assert.match(message, /Места:<\/b> 2/);
  assert.match(message, /\$90 \(USD\)/);
  assert.match(message, /Два погружения · Участник 2/);
  const routing = {
    botToken: "placeholder",
    ruChatId: "-1001",
    internationalChatId: "-1002",
  };
  for (const locale of ["ru", "en", "de"] as const) {
    const target = resolveTelegramTarget(locale, routing);
    assert.equal(
      target.ok ? target.group : null,
      locale === "ru" ? "ru" : "international",
    );
  }
});

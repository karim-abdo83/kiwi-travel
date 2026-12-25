import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

process.env.NEXT_PUBLIC_PRIVATE_TOURS_ENABLED = "true";

const {
  buildBookingDoneTelegramMessage,
  buildBookingTelegramMessage,
  dispatchBookingTelegramNotification,
  resolveAuthoritativeBookingLocale,
  resolveStoredBookingLocale,
  resolveTelegramTarget,
} = await import("./booking-telegram");
const { resolveBookingPricing } = await import("./booking-pricing");
const { groupCardPrice, resolveStandardCardPrice } = await import("../../lib/group-card-price");

const RU_CHAT_ID = "-1001111111111";
const INTL_CHAT_ID = "-1002222222222";
const TEST_CONFIG = {
  botToken: "000000:synthetic-test-token",
  legacyAdminChatId: RU_CHAT_ID,
  legacyEnglishChatId: INTL_CHAT_ID,
};

function baseBookingInput(overrides: Record<string, unknown> = {}) {
  return {
    name: "Synthetic Test",
    adultsCount: 2,
    childrenCount: 1,
    infantsCount: 1,
    phone: "+201000000000",
    email: "synthetic@example.invalid",
    hotelNameAddress: "Test Hotel",
    roomNumberOrSpecialRequests: "Room 101",
    date: "2026-12-30",
    ...overrides,
  };
}

function baseTrip(overrides: Record<string, unknown> = {}) {
  return {
    serviceFormat: "group" as const,
    isVip: false,
    manualQuote: false,
    partyPricesInCents: [] as number[],
    ticketPricing: null,
    adultTripPriceInCents: 6000, // $60 USD (RU)
    englishAdultTripPriceInCents: 4500, // €45 EUR (EN / DE)
    childTripPriceInCents: 2000, // 20
    ...overrides,
  };
}

test("RU booking routes ONLY to Russian Telegram group in Russian with USD", async () => {
  const trip = baseTrip();
  const pricing = resolveBookingPricing(
    trip,
    baseBookingInput({ bookingLocale: "ru", pricingLocale: "ru" }),
    "en", // even if next-intl getLocale() wrongly returned "en"
  );
  assert.equal(pricing.bookingCurrency, "USD");
  assert.equal(pricing.adultUnitPrice, 6000);
  assert.equal(pricing.childUnitPrice, 2000);
  assert.equal(pricing.totalPriceInCents, 14000); // 2 * $60 + 1 * $20 + 1 infant free

  const locale = resolveAuthoritativeBookingLocale({
    bookingLocale: "ru",
    pricingLocale: "ru",
    referer: "https://karimtor.com/ru/trips/test-tour",
  });
  assert.equal(locale, "ru");

  const message = buildBookingTelegramMessage({
    locale: locale!,
    bookingId: 501,
    tripId: 10,
    tripSlug: "test-tour",
    tripTitleRu: "Обзорная экскурсия",
    tripTitleEn: "City Tour",
    customerName: "Ivan & Anna",
    customerEmail: "synthetic@example.invalid",
    customerPhone: "+79000000000",
    bookingDate: "2026-12-30",
    adultsCount: 2,
    childrenCount: 1,
    infantsCount: 1,
    totalPriceInCents: pricing.totalPriceInCents,
    currency: pricing.bookingCurrency,
    appUrl: "https://karimtor.com",
  });

  const sentRequests: { url: string; chatId: string; text: string }[] = [];
  const res = await dispatchBookingTelegramNotification({
    locale,
    message,
    config: TEST_CONFIG,
    logger: { log() {}, warn() {}, error() {} },
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { chat_id: string; text: string };
      sentRequests.push({ url: String(url), chatId: body.chat_id, text: body.text });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch,
  });

  assert.equal(res.sent, true);
  assert.equal(sentRequests.length, 1);
  assert.equal(sentRequests[0]!.chatId, RU_CHAT_ID);
  assert.match(sentRequests[0]!.text, /Новая бронь/);
  assert.match(sentRequests[0]!.text, /\$140 \(USD\)/);
  assert.match(sentRequests[0]!.text, /Ivan &amp; Anna/);
  assert.match(sentRequests[0]!.text, /https:\/\/karimtor\.com\/ru\/trips\/test-tour/);
});

test("EN booking routes ONLY to International Telegram group in English with EUR", async () => {
  const trip = baseTrip();
  const pricing = resolveBookingPricing(
    trip,
    baseBookingInput({ bookingLocale: "en", pricingLocale: "en" }),
    "en",
  );
  assert.equal(pricing.bookingCurrency, "EUR");
  assert.equal(pricing.adultUnitPrice, 4500);
  assert.equal(pricing.totalPriceInCents, 11000); // 2 * €45 + 1 * €20 + 1 infant free

  const locale = resolveAuthoritativeBookingLocale({
    bookingLocale: "en",
    referer: "https://karimtor.com/en/trips/test-tour",
  });
  assert.equal(locale, "en");

  const message = buildBookingTelegramMessage({
    locale: locale!,
    bookingId: 502,
    tripId: 10,
    tripSlug: "test-tour",
    tripTitleRu: "Обзорная экскурсия",
    tripTitleEn: "City Tour",
    customerName: "John Doe",
    customerEmail: "synthetic@example.invalid",
    customerPhone: "+441234567890",
    bookingDate: "2026-12-30",
    adultsCount: 2,
    childrenCount: 1,
    infantsCount: 1,
    totalPriceInCents: pricing.totalPriceInCents,
    currency: pricing.bookingCurrency,
    appUrl: "https://karimtor.com",
  });

  const sentRequests: { chatId: string; text: string }[] = [];
  const res = await dispatchBookingTelegramNotification({
    locale,
    message,
    config: TEST_CONFIG,
    logger: { log() {}, warn() {}, error() {} },
    fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { chat_id: string; text: string };
      sentRequests.push({ chatId: body.chat_id, text: body.text });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch,
  });

  assert.equal(res.sent, true);
  assert.equal(sentRequests.length, 1);
  assert.equal(sentRequests[0]!.chatId, INTL_CHAT_ID);
  assert.match(sentRequests[0]!.text, /New booking/);
  assert.match(sentRequests[0]!.text, /<b>Locale:<\/b> EN/);
  assert.match(sentRequests[0]!.text, /€110 \(EUR\)/);
  assert.match(sentRequests[0]!.text, /https:\/\/karimtor\.com\/en\/trips\/test-tour/);
});

test("DE booking routes ONLY to International group in English with EUR and preserves DE locale", async () => {
  const trip = baseTrip();
  const pricing = resolveBookingPricing(
    trip,
    baseBookingInput({ bookingLocale: "de", pricingLocale: "de" }),
    "en",
  );
  assert.equal(pricing.bookingCurrency, "EUR");
  assert.equal(pricing.adultUnitPrice, 4500);
  assert.equal(pricing.totalPriceInCents, 11000);

  const locale = resolveAuthoritativeBookingLocale({
    bookingLocale: "de",
    referer: "https://karimtor.com/de/trips/test-tour",
  });
  assert.equal(locale, "de");

  const message = buildBookingTelegramMessage({
    locale: locale!,
    bookingId: 503,
    tripId: 10,
    tripSlug: "test-tour",
    tripTitleRu: "Обзорная экскурсия",
    tripTitleEn: "City Tour",
    tripTitleDe: "Stadtrundfahrt",
    customerName: "Hans Mueller",
    customerEmail: "synthetic@example.invalid",
    customerPhone: "+4915112345678",
    bookingDate: "2026-12-30",
    adultsCount: 2,
    childrenCount: 1,
    infantsCount: 1,
    totalPriceInCents: pricing.totalPriceInCents,
    currency: pricing.bookingCurrency,
    appUrl: "https://karimtor.com",
  });

  const sentRequests: { chatId: string; text: string }[] = [];
  const res = await dispatchBookingTelegramNotification({
    locale,
    message,
    config: TEST_CONFIG,
    logger: { log() {}, warn() {}, error() {} },
    fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { chat_id: string; text: string };
      sentRequests.push({ chatId: body.chat_id, text: body.text });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch,
  });

  assert.equal(res.sent, true);
  assert.equal(sentRequests.length, 1);
  assert.equal(sentRequests[0]!.chatId, INTL_CHAT_ID);
  assert.match(sentRequests[0]!.text, /New booking/);
  assert.match(sentRequests[0]!.text, /<b>Locale:<\/b> DE/);
  assert.match(sentRequests[0]!.text, /€110 \(EUR\)/);
  assert.match(sentRequests[0]!.text, /https:\/\/karimtor\.com\/de\/trips\/test-tour/);
});

test("Standard EN/DE tour without independent EUR price does NOT fake EUR symbol on USD price", () => {
  const trip = baseTrip({ englishAdultTripPriceInCents: null });
  const pricing = resolveBookingPricing(
    trip,
    baseBookingInput({ bookingLocale: "en", pricingLocale: "en", childrenCount: 0, infantsCount: 0 }),
    "en",
  );
  assert.equal(pricing.adultUnitPrice, 6000);
  assert.equal(pricing.totalPriceInCents, 12000);
  assert.equal(pricing.bookingCurrency, "USD");
});

test("Tiered ticket pricing uses independent RU USD and EN/DE EUR plans and preserves DE", () => {
  const ruCatId = "11111111-1111-4111-8111-111111111111";
  const enDeCatId = "22222222-2222-4222-8222-222222222222";
  const trip = baseTrip({
    ticketPricing: {
      ru: {
        currency: "USD" as const,
        capacity: 10,
        categories: [
          {
            id: ruCatId,
            labels: { ru: "Взрослый" },
            minAge: 12,
            maxAge: null,
            countsForPricing: true,
            countsForCapacity: true,
            rate: { kind: "tiered" as const, prices: [80, 50, 40] },
          },
        ],
      },
      enDe: {
        currency: "EUR" as const,
        capacity: 10,
        categories: [
          {
            id: enDeCatId,
            labels: { en: "Adult", de: "Erwachsener" },
            minAge: 12,
            maxAge: null,
            countsForPricing: true,
            countsForCapacity: true,
            rate: { kind: "tiered" as const, prices: [70, 45, 35] },
          },
        ],
      },
    },
  });

  const ruPricing = resolveBookingPricing(
    trip,
    baseBookingInput({
      bookingLocale: "ru",
      pricingLocale: "ru",
      adultsCount: 2,
      childrenCount: 0,
      infantsCount: 0,
      ticketSelection: { [ruCatId]: 2 },
      expectedTicketTotal: { currency: "USD", cents: 10000 },
    }),
    "en",
  );
  assert.equal(ruPricing.bookingCurrency, "USD");
  assert.equal(ruPricing.totalPriceInCents, 10000);
  assert.equal(ruPricing.ticketPriceSnapshot?.locale, "ru");

  const dePricing = resolveBookingPricing(
    trip,
    baseBookingInput({
      bookingLocale: "de",
      pricingLocale: "de",
      adultsCount: 2,
      childrenCount: 0,
      infantsCount: 0,
      ticketSelection: { [enDeCatId]: 2 },
      expectedTicketTotal: { currency: "EUR", cents: 9000 },
    }),
    "en",
  );
  assert.equal(dePricing.bookingCurrency, "EUR");
  assert.equal(dePricing.totalPriceInCents, 9000);
  assert.equal(dePricing.ticketPriceSnapshot?.locale, "de");
  assert.equal(dePricing.ticketPriceSnapshot?.items[0]?.label, "Erwachsener");
});

test("Private & VIP Package Pricing + Pickup charges keep USD and EUR strictly independent", () => {
  const trip = baseTrip({
    serviceFormat: "private" as const,
    isVip: true,
    adultTripPriceInCents: 20000, // $200 base USD
    englishAdultTripPriceInCents: 18000, // €180 base EUR
    ticketPricing: {
      package: { included: 2, capacity: 8, extraUsd: 35, extraEur: 30 },
    },
  });
  const pickupOptionsRu = [
    { destinationId: 1, label: "Шарм", usdCents: 0, eurCents: 0 },
    { destinationId: 2, label: "Дахаб", usdCents: 4000, eurCents: 3500 },
  ];
  const pickupOptionsDe = [
    { destinationId: 1, label: "Scharm El-Scheich", usdCents: 0, eurCents: 0 },
    { destinationId: 2, label: "Dahab", usdCents: 4000, eurCents: 3500 },
  ];

  // RU: base $200 + 1 extra ($35) = $235 + pickup $40 = $275 USD
  const ruPkg = resolveBookingPricing(
    trip,
    baseBookingInput({
      bookingLocale: "ru",
      pricingLocale: "ru",
      adultsCount: 3,
      childrenCount: 0,
      infantsCount: 0,
      expectedTicketTotal: { currency: "USD", cents: 23500 },
      pickupDestinationId: 2,
      expectedPickupTotal: { currency: "USD", cents: 27500 },
    }),
    "en",
    pickupOptionsRu,
  );
  assert.equal(ruPkg.bookingCurrency, "USD");
  assert.equal(ruPkg.totalPriceInCents, 27500);
  assert.equal(ruPkg.pickupSnapshot?.currency, "USD");
  assert.equal(ruPkg.pickupSnapshot?.feeInCents, 4000);

  // DE: base €180 + 1 extra (€30) = €210 + pickup €35 = €245 EUR
  const dePkg = resolveBookingPricing(
    trip,
    baseBookingInput({
      bookingLocale: "de",
      pricingLocale: "de",
      adultsCount: 3,
      childrenCount: 0,
      infantsCount: 0,
      expectedTicketTotal: { currency: "EUR", cents: 21000 },
      pickupDestinationId: 2,
      expectedPickupTotal: { currency: "EUR", cents: 24500 },
    }),
    "en",
    pickupOptionsDe,
  );
  assert.equal(dePkg.bookingCurrency, "EUR");
  assert.equal(dePkg.totalPriceInCents, 24500);
  assert.equal(dePkg.pickupSnapshot?.currency, "EUR");
  assert.equal(dePkg.pickupSnapshot?.feeInCents, 3500);
  assert.equal(dePkg.ticketPriceSnapshot?.locale, "de");
  assert.equal(dePkg.ticketPriceSnapshot?.items[0]?.label, "Gruppe");
});

test("Legacy Private & VIP partyPricesInCents stays USD across card, page, and checkout even if englishAdultTripPriceInCents is set", () => {
  const trip = baseTrip({
    serviceFormat: "private" as const,
    isVip: true,
    adultTripPriceInCents: 6000,
    englishAdultTripPriceInCents: 5500,
    partyPricesInCents: [6000, 4500, 3500],
  });

  // Card / page header must NOT display €55 EUR when checkout uses USD partyPricesInCents
  for (const locale of ["en", "de", "ru"] as const) {
    const card = groupCardPrice(trip, locale);
    assert.deepEqual(card, { kind: "price", currency: "USD", cents: 6000 });
  }

  const pricing = resolveBookingPricing(
    trip,
    baseBookingInput({
      bookingLocale: "en",
      pricingLocale: "en",
      adultsCount: 1,
      childrenCount: 0,
      infantsCount: 0,
    }),
    "en",
  );
  assert.equal(pricing.bookingCurrency, "USD");
  assert.equal(pricing.totalPriceInCents, 6000);
});

test("Card price matches checkout EUR for ticketPricing.enDe and USD when EN EUR price is missing", () => {
  const fixedCatId = "33333333-3333-4333-8333-333333333333";
  const eurFixedPlanTrip = baseTrip({
    serviceFormat: "group" as const,
    englishAdultTripPriceInCents: null,
    ticketPricing: {
      enDe: {
        currency: "EUR" as const,
        capacity: 10,
        categories: [
          {
            id: fixedCatId,
            labels: { en: "Adult", de: "Erwachsener" },
            minAge: 12,
            maxAge: null,
            countsForPricing: true,
            countsForCapacity: true,
            rate: { kind: "fixed" as const, price: 75 },
          },
        ],
      },
    },
  });
  assert.deepEqual(resolveStandardCardPrice(eurFixedPlanTrip, "en"), {
    currency: "EUR",
    cents: 7500,
  });
  assert.deepEqual(resolveStandardCardPrice(eurFixedPlanTrip, "de"), {
    currency: "EUR",
    cents: 7500,
  });

  const missingEurStandardTrip = baseTrip({
    serviceFormat: "group" as const,
    adultTripPriceInCents: 3100,
    englishAdultTripPriceInCents: null,
  });
  assert.deepEqual(resolveStandardCardPrice(missingEurStandardTrip, "en"), {
    currency: "USD",
    cents: 3100,
  });
  assert.deepEqual(resolveStandardCardPrice(missingEurStandardTrip, "de"), {
    currency: "USD",
    cents: 3100,
  });
});

test("Missing locale, missing Chat ID, or duplicate Chat IDs fail closed without wrong-group delivery", async () => {
  let fetchCalls = 0;
  const mockFetch = (async () => {
    fetchCalls += 1;
    return new Response("ok", { status: 200 });
  }) as typeof fetch;
  const errors: string[] = [];
  const logger = {
    log() {},
    warn() {},
    error(...args: unknown[]) {
      errors.push(args.map(String).join(" "));
    },
  };

  // Missing locale
  const missingLocale = resolveAuthoritativeBookingLocale({
    referer: "https://karimtor.com/api/trpc/tripBooking.create",
  });
  assert.equal(missingLocale, null);
  const res1 = await dispatchBookingTelegramNotification({
    locale: missingLocale,
    message: "ignored",
    config: TEST_CONFIG,
    fetchImpl: mockFetch,
    logger,
  });
  assert.equal(res1.sent, false);
  assert.equal(res1.reason, "missing_locale");

  // Missing RU Chat ID must NEVER fall back to International group
  const res2 = await dispatchBookingTelegramNotification({
    locale: "ru",
    message: "ru test",
    config: { botToken: "token", legacyEnglishChatId: INTL_CHAT_ID },
    fetchImpl: mockFetch,
    logger,
  });
  assert.equal(res2.sent, false);
  assert.equal(res2.reason, "missing_ru_chat_id");

  // Missing International Chat ID must NEVER fall back to Russian group
  const res3 = await dispatchBookingTelegramNotification({
    locale: "de",
    message: "de test",
    config: { botToken: "token", legacyAdminChatId: RU_CHAT_ID },
    fetchImpl: mockFetch,
    logger,
  });
  assert.equal(res3.sent, false);
  assert.equal(res3.reason, "missing_international_chat_id");

  // Duplicate RU and International Chat IDs refused
  const res4 = await dispatchBookingTelegramNotification({
    locale: "ru",
    message: "ru test",
    config: {
      botToken: "token",
      ruChatId: RU_CHAT_ID,
      internationalChatId: RU_CHAT_ID,
    },
    fetchImpl: mockFetch,
    logger,
  });
  assert.equal(res4.sent, false);
  assert.equal(res4.reason, "duplicate_group_chat_id");

  assert.equal(fetchCalls, 0);
  assert.equal(errors.length, 4);
});

test("Explicit TELEGRAM_RU_CHAT_ID and TELEGRAM_INTERNATIONAL_CHAT_ID take precedence over legacy vars", () => {
  const targetRu = resolveTelegramTarget("ru", {
    ruChatId: "-1009990001",
    legacyAdminChatId: RU_CHAT_ID,
    internationalChatId: "-1009990002",
    legacyEnglishChatId: INTL_CHAT_ID,
  });
  assert.equal(targetRu.ok, true);
  if (targetRu.ok) {
    assert.equal(targetRu.chatId, "-1009990001");
    assert.equal(targetRu.chatIdSource, "TELEGRAM_RU_CHAT_ID");
  }

  const targetDe = resolveTelegramTarget("de", {
    ruChatId: "-1009990001",
    legacyAdminChatId: RU_CHAT_ID,
    internationalChatId: "-1009990002",
    legacyEnglishChatId: INTL_CHAT_ID,
  });
  assert.equal(targetDe.ok, true);
  if (targetDe.ok) {
    assert.equal(targetDe.chatId, "-1009990002");
    assert.equal(targetDe.chatIdSource, "TELEGRAM_INTERNATIONAL_CHAT_ID");
    assert.equal(targetDe.originalLocale, "de");
    assert.equal(targetDe.language, "en");
  }
});

test("Referer and attribution fallback resolve locale for in-flight clients without bookingLocale", () => {
  assert.equal(
    resolveAuthoritativeBookingLocale({
      referer: "https://karimtor.com/ru/trips/cairo-pyramids",
    }),
    "ru",
  );
  assert.equal(
    resolveAuthoritativeBookingLocale({
      attribution: JSON.stringify({ lastLandingPage: "/de/trips/luxor-tour" }),
    }),
    "de",
  );
  assert.equal(
    resolveStoredBookingLocale({
      ticketPriceSnapshot: { locale: "de" },
      lastLandingPage: "/en/trips/old",
    }),
    "de",
  );
  assert.equal(
    resolveStoredBookingLocale({ lastLandingPage: "/ru/trips/sharm" }),
    "ru",
  );
  assert.match(
    buildBookingDoneTelegramMessage({
      bookingId: 77,
      locale: "de",
      appUrl: "https://karimtor.com",
    }),
    /<b>Locale:<\/b> DE/,
  );
});

test("Customer-facing Telegram buttons remain independent and correctly split for RU vs EN/DE", () => {
  const root = process.cwd();
  const files = [
    "src/app/[locale]/(main)/_components/contacts-sidebar.tsx",
    "src/app/[locale]/(main)/_components/drawer-button.tsx",
    "src/app/[locale]/(main)/_components/footer.tsx",
    "src/app/[locale]/(main)/trips/[slug]/page.tsx",
    "src/app/[locale]/layout.tsx",
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(root, rel), "utf8");
    assert.match(
      content,
      /locale === "en" \|\| locale === "de"[\s\S]*?https:\/\/t\.me\/karimtouren/,
      `${rel} must route EN and DE customer Telegram link to @karimtouren`,
    );
    assert.doesNotMatch(
      content,
      /TELEGRAM_ADMIN_CHAT_ID|TELEGRAM_RU_CHAT_ID|TELEGRAM_ENGLISH_BOOKINGS_CHAT_ID|TELEGRAM_INTERNATIONAL_CHAT_ID/,
      `${rel} must remain independent of internal Telegram booking group IDs`,
    );
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { scenarios } from "../../scripts/pricing-preview/scenarios";
import {
  activationIssues,
  advertisedTicket,
  quoteDynamic,
  type DynamicSelection,
} from "./dynamic-pricing";
import { advertisedDetails, pricingLabels } from "./dynamic-pricing-labels";
import {
  conflictingBaseTickets,
  reconcileBookingSelection,
} from "./dynamic-booking-selection";
import { resolveBookingPricing } from "@/server/api/booking-pricing";
import {
  activatePricing,
  changePricing,
  publicPricing,
} from "@/server/api/dynamic-pricing";
import { pricingCachePaths } from "@/server/api/pricing-cache-paths";
import { getTripSeo } from "@/lib/trip-seo";
import { BookingEmail } from "@/server/api/email/booking-email";
import { BookingTicketSummary } from "@/components/dashboard/booking-ticket-summary";

const legacy = {
  legacyPricingSaved: true,
  serviceFormat: "group" as const,
  isAvailable: true,
  isVip: false,
  manualQuote: false,
  adultTripPriceInCents: 0,
  englishAdultTripPriceInCents: null,
  originalAdultTripPriceInCents: null,
  childTripPriceInCents: 0,
  partyPricesInCents: [] as number[],
  ticketPricing: null,
};

test("H1 · checkout rejects restricted-only, zero-seat and zero-total bookings", () => {
  const config = structuredClone(scenarios.group.config);
  const [adult, child, , infant] = config.ru.tickets;
  const adultLine = { ticketId: adult!.id, quantity: 1, ages: [22] };
  const infantLine = { ticketId: infant!.id, quantity: 1, ages: [0] };
  const state = activatePricing(config);
  const guest = {
    name: "Preview Guest",
    phone: "+201003000000",
    date: "2027-03-01",
    adultsCount: 1,
    childrenCount: 0,
    infantsCount: 0,
    pricingRevision: state.pricingRevision!,
    bookingLocale: "ru" as const,
  };

  for (const line of [
    infantLine,
    { ticketId: child!.id, quantity: 1, ages: [8] },
  ]) {
    const dynamicSelection = { lines: [line] };
    assert.equal(quoteDynamic(config.ru, dynamicSelection, "ru"), null);
    assert.throws(
      () =>
        resolveBookingPricing(
          { ...legacy, ...state },
          { ...guest, dynamicSelection },
          "ru",
        ),
      /Invalid ticket selection/,
    );
  }

  const accompanied = resolveBookingPricing(
    { ...legacy, ...state },
    {
      ...guest,
      dynamicSelection: { lines: [adultLine, infantLine] },
      expectedTicketTotal: { currency: "USD", cents: 7000 },
    },
    "ru",
  );
  assert.deepEqual(
    [
      accompanied.ticketPeople,
      accompanied.dynamicSnapshot?.seats,
      accompanied.totalPriceInCents,
    ],
    [2, 1, 7000],
  );

  adult!.seatsPerTraveler = 0;
  assert.equal(quoteDynamic(config.ru, { lines: [adultLine] }, "ru"), null);
  adult!.seatsPerTraveler = 1;
  adult!.price = 0;
  assert.equal(quoteDynamic(config.ru, { lines: [adultLine] }, "ru"), null);
});

test("H2 · quantity and age edits keep valid assignments by traveler identity", () => {
  const plan = structuredClone(scenarios.yacht.config.enDe);
  const [yacht, one, two] = plan.tickets;
  yacht!.minAge = 0;
  one!.minAge = 18;
  const upstream = {
    id: "e1829a8a-d9d0-420a-8000-000000000082",
    labels: { en: "Shore transfer" },
    method: "group" as const,
    price: 50,
    minAge: 0,
  };
  plan.tickets.push(upstream);
  const first = {
    ticketId: upstream.id,
    quantity: 1,
    travelers: 1,
    ages: [25],
  };
  const main = { ticketId: yacht!.id, quantity: 2, ages: [24, 28] };
  const extras = [
    { ticketId: one!.id, quantity: 1, guests: [1] },
    { ticketId: two!.id, quantity: 1, guests: [2] },
  ];
  const current = { lines: [first, main, ...extras] };

  const grown = reconcileBookingSelection(
    plan,
    current,
    [
      { ...first, travelers: 2, ages: undefined },
      { ...main, quantity: 3, ages: undefined },
    ],
    undefined,
  );
  assert.equal(grown.removed, 0);
  assert.deepEqual(
    grown.selection.lines.map(({ ages, guests }) => ages ?? guests),
    [[25, -1], [24, 28, -1], [2], [3]],
  );
  const edited = reconcileBookingSelection(
    plan,
    grown.selection,
    [
      { ...first, travelers: 2, ages: [25, 31] },
      { ...main, quantity: 3, ages: [17, 28, 34] },
    ],
    undefined,
  );
  assert.equal(edited.removed, 1);
  assert.deepEqual(edited.selection.lines[2]?.guests, [3]);
  assert.equal(edited.selection.lines[2]?.ticketId, two!.id);
  assert.ok(quoteDynamic(plan, edited.selection, "en"));
  const shrunk = reconcileBookingSelection(
    plan,
    edited.selection,
    [first, { ...main, quantity: 1, ages: undefined }],
    undefined,
  );
  assert.equal(shrunk.removed, 1);
  assert.deepEqual(
    shrunk.selection.lines.map(({ ages }) => ages),
    [[25], [17]],
  );
});

test("H3 · legacy provenance survives activation regardless of legacy rate type", () => {
  const active = { ...activatePricing(scenarios.group.config), ...legacy };
  const types = [
    { manualQuote: true },
    { partyPricesInCents: [18000, 10000] },
    {
      ticketPricing: { ru: { currency: "USD", capacity: 10, categories: [] } },
    },
    { adultTripPriceInCents: 6250 },
  ];
  for (const values of types) {
    const record = { ...active, ...values };
    const restored = {
      ...record,
      ...changePricing(record, { action: "restore" }),
    };
    assert.equal(restored.pricingSystem, "legacy");
    assert.deepEqual(restored.dynamicPricingDraft, active.dynamicPricing);
    for (const [field, value] of Object.entries(values))
      assert.deepEqual(Reflect.get(restored, field), value);
  }
  assert.throws(
    () =>
      changePricing(
        { ...active, legacyPricingSaved: false },
        { action: "restore" },
      ),
    /no saved Legacy Pricing/,
  );
});

test("H5 · advertised eligible age caps are shown in all three display languages", () => {
  const config = structuredClone(scenarios.group.config);
  config.ru.tickets[0]!.maxAge = 65;
  config.enDe.tickets[0]!.maxAge = 65;
  assert.deepEqual(activationIssues(config), []);
  for (const locale of ["ru", "en", "de"] as const) {
    const market = locale === "ru" ? "ru" : "enDe";
    const price = advertisedTicket(config[market], market)!;
    assert.match(advertisedDetails(price, locale), /12–65/);
    assert.equal(
      quoteDynamic(
        config[market],
        {
          lines: [{ quantity: 1, ticketId: price.ticketId, ages: [66] }],
        },
        locale,
      ),
      null,
    );
  }
});

test("M1 · production authorization uses Clerk and never imports the preview harness", () => {
  const middleware = readFileSync(
    new URL("../middleware.ts", import.meta.url),
    "utf8",
  );
  const trpc = readFileSync(
    new URL("../server/api/trpc.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    middleware,
    /isAdminRoute\(req\) && !hasAdminAccess\(sessionClaims\)/,
  );
  assert.match(
    trpc,
    /const adminMiddleware[\s\S]*const \{ sessionClaims \} = await auth\(\)/,
  );
  assert.doesNotMatch(
    middleware + trpc,
    /isLocalPricingPreview|KIWI_PRICING_LOCAL_PREVIEW/,
  );
});

test("M2 · all six pricing campaigns and affected listing, detail and related paths are invalidated", () => {
  const destinations = ["alanya", "antalya", "belek", "kemer", "side"].map(
    (slug) => slug + "-day-tours",
  );
  const paths = pricingCachePaths(
    ["changed-trip", "related-trip"],
    destinations,
  );
  for (const locale of ["ru", "en", "de"]) {
    for (const campaign of [
      ...destinations.map((slug) => slug.replace("-day-tours", "")),
      "alanya-antalya-kemer",
    ]) {
      assert.ok(paths.includes(`/${locale}/google-ads/${campaign}-excursions`));
    }
    for (const suffix of [
      "",
      "/trips",
      "/private-tours",
      "/trips/changed-trip",
      "/trips/related-trip",
      "/destinations/belek-day-tours",
    ]) {
      assert.ok(paths.includes(`/${locale}${suffix}`));
    }
  }
  assert.ok(
    !pricingCachePaths(["cairo"], ["hurghada"]).some((path) =>
      path.includes("/google-ads/"),
    ),
  );
});

test("M3 · incompatible group fields cannot overcharge three $50 tickets", () => {
  const config = structuredClone(scenarios.group.config);
  const adult = config.ru.tickets[0]!;
  Object.assign(adult, { price: 50, included: 1, additionalPrice: 20 });
  const selection = {
    lines: [{ ticketId: adult.id, quantity: 3, ages: [23, 24, 25] }],
  };
  assert.equal(
    quoteDynamic(config.ru, selection, "ru")?.totalPriceInCents,
    15000,
  );
  assert.match(activationIssues(config).join(" "), /only to Per Group/);
  const vehicles = structuredClone(scenarios.vehicles.config.ru);
  const quad = vehicles.tickets[0]!;
  Object.assign(quad, { included: 1, additionalPrice: 30 });
  assert.equal(
    quoteDynamic(
      vehicles,
      { lines: [{ ticketId: quad.id, quantity: 2, travelers: 4 }] },
      "ru",
    )?.totalPriceInCents,
    5000,
  );
});

test("M6 and M7 · Dashboard booking requests and voucher show the stored breakdown and correct cents", () => {
  const plan = scenarios.yacht.config.enDe;
  const selection: DynamicSelection = {
    lines: [
      { ticketId: plan.tickets[0]!.id, quantity: 2 },
      { ticketId: plan.tickets[1]!.id, quantity: 1, guests: [0] },
      { ticketId: plan.tickets[2]!.id, quantity: 1, guests: [1] },
    ],
  };
  const quote = quoteDynamic(plan, selection, "de")!;
  const dashboard = renderToStaticMarkup(
    <BookingTicketSummary
      booking={{
        ticketPriceSnapshot: quote,
        pickupSnapshot: null,
        totalPriceInCents: 8000,
        adultsCount: 2,
        childrenCount: 0,
        infantsCount: 0,
      }}
    />,
  );
  assert.match(dashboard, /2 travelers · 2 seats/);
  assert.match(dashboard, /80\.00 EUR/);
  assert.match(dashboard, /Two dives · Travelers 2/);

  const voucher = renderToStaticMarkup(
    <BookingEmail
      bookingId={1}
      bookingLink="http://localhost:3091/bookings/1"
      translations={(key) => key}
      bookingData={{
        fullName: "Preview Guest",
        email: "",
        phoneNumber: "",
        bookingDate: "",
        tripTitle: "Fixture",
        numberOfPeople: 1,
        adultsCount: 1,
        childrenCount: 0,
        infantsCount: 0,
        totalAmount: 62.5,
        currency: "USD",
      }}
    />,
  );
  assert.match(voucher, /\$62\.50/);
});

test("M8 · unpublished V2 public pricing and SEO price fragments are redacted", () => {
  const active = {
    ...legacy,
    ...activatePricing(scenarios.group.config),
    slug: "quad-safari-in-hurghada",
  };
  assert.match(getTripSeo(active, "ru")!.title, /\$70/);
  const unpublished = { ...active, isAvailable: false };
  const result = publicPricing(unpublished);
  assert.equal(result.dynamicPricing, null);
  assert.equal(result.dynamicAdvertised, null);
  assert.equal(result.pricingRevision, null);
  assert.doesNotMatch(getTripSeo(unpublished, "ru")!.title, /\$70/);
});

test("L3 · calculator names the incompatible options and keeps German nouns capitalized", () => {
  const plan = structuredClone(scenarios.vehicles.config.enDe);
  for (const ticket of plan.tickets) ticket.exclusiveGroup = "vehicle";
  const selection = {
    lines: plan.tickets.map((ticket) => ({
      ticketId: ticket.id,
      quantity: 1,
      travelers: 1,
    })),
  };
  assert.deepEqual(
    conflictingBaseTickets(plan, selection).map((ticket) => ticket.labels.de),
    ["Quad", "Buggy"],
  );
  assert.equal(quoteDynamic(plan, selection, "de"), null);
  assert.equal(pricingLabels("de").travelers, "Teilnehmer");
  assert.equal(pricingLabels("de").room, "Zimmernummer / besondere Wünsche");
  assert.equal(pricingLabels("ru").fullName, "Введите имя и фамилию");
});

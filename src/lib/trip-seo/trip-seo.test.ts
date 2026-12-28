import test from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_PRIVATE_TOURS_ENABLED = "true";

const { getTripSeo } = await import("./index");
const { sharmTrips } = await import("./sharm");
const { hurghadaTrips } = await import("./hurghada");
const { dahabTrips } = await import("./dahab");

const content = { ...sharmTrips, ...hurghadaTrips, ...dahabTrips };
const slugs = Object.keys(content);
const slug = "quad-safari-in-hurghada";

const trip = {
  slug,
  serviceFormat: null,
  isVip: false,
  manualQuote: false,
  partyPricesInCents: [] as number[],
  ticketPricing: null,
  adultTripPriceInCents: 12000,
  englishAdultTripPriceInCents: 10000,
};
const vip = { ...trip, isVip: true };
const category = {
  id: "c29eaa29-cc61-4329-a3b8-fd8f7acc5588",
  labels: { ru: "Взрослые" },
  minAge: 12,
  maxAge: null,
  countsForPricing: true,
  countsForCapacity: true,
};
const plan = (currency: "USD" | "EUR", rate: { kind: "fixed"; price: number } | { kind: "tiered"; prices: number[] }) => ({
  ru: { currency, capacity: 10, categories: [{ ...category, rate }] },
});
const title = (overrides: object) => getTripSeo({ ...trip, ...overrides }, "ru")!.title;

test("standard price", () => {
  assert.match(title({}), / от \$120$/);
  assert.match(title({ adultTripPriceInCents: 1250 }), / от \$12\.50$/);
});

test("legacy party prices: lowest group total, not the base price", () => {
  assert.match(title({ ...vip, partyPricesInCents: [9000, 6000] }), / от \$90 за группу$/);
});

test("ticket plans", () => {
  assert.match(title({ ticketPricing: plan("EUR", { kind: "fixed", price: 90 }) }), / от €100$/);
  assert.match(title({
    ...vip, adultTripPriceInCents: 0, ticketPricing: plan("USD", { kind: "tiered", prices: [90, 60] }),
  }), / от \$90 за группу$/);
});

test("package price", () => {
  assert.match(title({
    ...vip, adultTripPriceInCents: 9000,
    ticketPricing: { package: { included: 2, capacity: 6, extraUsd: 10, extraEur: 10 } },
  }), / от \$90 за группу$/);
});

test("price on request: no price in any title or description", () => {
  for (const item of slugs) {
    const seo = getTripSeo({ ...vip, slug: item, manualQuote: true }, "ru")!;
    for (const text of [seo.title, seo.description]) {
      assert.doesNotMatch(text, /\{price\}|\$|€|(^|\s)от$|Цена/i, item);
      assert.equal(text, text.trim());
    }
  }
});

test("every {price} is filled, and other languages have no custom content", () => {
  for (const item of slugs) {
    const seo = getTripSeo({ ...trip, slug: item }, "ru")!;
    assert.doesNotMatch(seo.title + seo.description, /\{price\}/, item);
    assert.equal(getTripSeo({ ...trip, slug: item }, "en"), undefined);
    assert.equal(getTripSeo({ ...trip, slug: item }, "de"), undefined);
  }
});

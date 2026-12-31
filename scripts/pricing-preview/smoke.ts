import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import SuperJSON from "superjson";
import postgres from "postgres";
import { scenarios } from "./scenarios";

const origin = "http://localhost:3091";
const database = new URL(process.env.KIWI_PREVIEW_DATABASE_URL ?? "");
if (
  process.env.KIWI_PREVIEW !== "true" ||
  database.hostname !== "127.0.0.1" ||
  database.pathname !== "/kt_pricing_v2" ||
  database.port !== "55483"
) {
  throw new Error(
    "Smoke test requires the isolated pricing database and loopback preview.",
  );
}
const sql = postgres(database.href, { max: 1, idle_timeout: 1 });
const post = async (procedure: string, data: unknown) =>
  rpc(procedure, data, true);

async function rpc(procedure: string, data?: unknown, mutate = false) {
  const input =
    data === undefined ? "" : JSON.stringify(SuperJSON.serialize(data));
  const query = input && !mutate ? "?input=" + encodeURIComponent(input) : "";
  const response = await fetch(origin + "/api/trpc/" + procedure + query, {
    method: mutate ? "POST" : "GET",
    headers: {
      origin,
      ...(mutate ? { "content-type": "application/json" } : {}),
    },
    body: mutate ? input : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  return {
    response,
    data: result.result?.data && SuperJSON.deserialize<any>(result.result.data),
    error: result.error?.json,
  };
}

async function call(procedure: string, data?: unknown, mutate = false) {
  const result = await rpc(procedure, data, mutate);
  assert.equal(
    result.response.status,
    200,
    procedure + " " + JSON.stringify(result.error),
  );
  return result.data;
}

async function page(path: string) {
  const response = await fetch(origin + path, {
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, 200, path);
  return response.text();
}

function offers(html: string) {
  const scripts = [
    ...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g),
  ].map(([, content]) => JSON.parse(content!));
  return scripts.find((script) => script.offers)?.offers;
}

const admin = await call("trip.adminList");
const quoteFixture = admin.find(
  (row: { slug: string }) => row.slug === "pricing-v2-quote",
);
assert.ok(quoteFixture);
for (const locale of ["ru", "en", "de"]) {
  const defaultResults = await call("trip.listSearch", {
    locale,
    search: quoteFixture.slug,
    price: { lower: 0, greater: 10000 },
  });
  assert.ok(
    defaultResults.items.some(
      (row: { id: number }) => row.id === quoteFixture.id,
    ),
  );
  const budgetResults = await call("trip.listSearch", {
    locale,
    search: quoteFixture.slug,
    price: { lower: 1, greater: 100 },
  });
  assert.ok(
    !budgetResults.items.some(
      (row: { id: number }) => row.id === quoteFixture.id,
    ),
  );
}
const switchTrip = admin.find(
  (trip: { slug: string }) => trip.slug === "pricing-v2-switch",
);
assert.ok(switchTrip?.hasPricingDraft);
assert.equal(switchTrip.pricingSystem, "legacy");
const switchId = switchTrip.id as number;
const readSwitch = () => call("trip.adminView", switchId);
const featuredSwitch = async () =>
  (await call("trip.listFeatured")).find(
    (record: { id: number }) => record.id === switchId,
  );

const customerPath = "/ru/trips/pricing-v2-switch";

let adminTrip = await readSwitch();
const original = adminTrip.adultTripPriceInCents;
assert.equal(original, 6250);
assert.equal(offers(await page(customerPath)).price, "62.50");
assert.match(
  await page("/en/dashboard/trips/edit/" + switchId),
  /Pricing &amp; Tickets/,
);

try {
  const incomplete = structuredClone(scenarios.group.config);
  incomplete.enDe.advertisedId = undefined;
  const invalid = await post("trip.adminSavePricing", {
    id: switchId,
    updatedAt: adminTrip.updatedAt,
    change: { action: "activate", pricing: incomplete },
  });
  assert.equal(invalid.response.status, 400);
  await call(
    "trip.adminSavePricing",
    {
      id: switchId,
      updatedAt: adminTrip.updatedAt,
      change: { action: "draft", pricing: scenarios.group.config },
    },
    true,
  );
  assert.equal(offers(await page(customerPath)).price, "62.50");
  adminTrip = await readSwitch();
  assert.equal((await featuredSwitch()).adultTripPriceInCents, 6250);

  await call(
    "trip.adminSavePricing",
    {
      id: switchId,
      updatedAt: adminTrip.updatedAt,
      change: { action: "activate", pricing: scenarios.group.config },
    },
    true,
  );
  adminTrip = await readSwitch();
  assert.equal(adminTrip.isAvailable, true);
  assert.equal(adminTrip.adultTripPriceInCents, original);
  assert.equal(adminTrip.dynamicPricingDraft, null);
  for (const [locale, expectedPrice, currency] of [
    ["ru", "70.00", "USD"],
    ["en", "65.00", "EUR"],
    ["de", "65.00", "EUR"],
  ]) {
    const offer = offers(await page("/" + locale + "/trips/pricing-v2-switch"));
    assert.deepEqual(
      [offer.price, offer.priceCurrency],
      [expectedPrice, currency],
    );
  }
  const search = await rpc("trip.listSearch", {
    locale: "de",
    price: { lower: 65, greater: 65 },
  });
  assert.equal(search.response.status, 200);
  assert.match(search.response.headers.get("cache-control") ?? "", /no-store/);
  const card = search.data.items.find(
    (tour: { id: number }) => tour.id === switchId,
  );
  assert.ok(card);
  assert.equal(card.adultTripPriceInCents, 0);
  assert.equal(card.originalAdultTripPriceInCents, null);
  assert.equal(card.ticketPricing, null);
  assert.equal(card.dynamicAdvertised.enDe.cents, 6500);
  assert.equal((await featuredSwitch()).dynamicAdvertised.ru.cents, 7000);
  assert.ok(
    /line-through[^>]*>90\s*\$/.test(await page(customerPath)),
    "Russian compare-at price uses the same USD placement as selling price",
  );
  assert.ok(
    /line-through[^>]*>82\s*€/.test(await page("/de/trips/pricing-v2-switch")),
    "German compare-at price uses the same EUR placement as selling price",
  );

  const quote = await page("/en/trips/pricing-v2-quote");
  assert.equal(offers(quote), undefined);
  assert.match(quote, /Request a quote/);
  assert.ok(
    (await page("/ru/destinations/pricing-lab")).includes("От 100"),
    "destination includes the advertised Cairo price",
  );
  assert.ok(
    (await page("/en/private-tours")).includes("From €93"),
    "Private & VIP includes advertised Cairo EUR price",
  );
  assert.match(await page("/api/feed-en"), /<g:price>93\.00 EUR<\/g:price>/);
  assert.match(await page("/api/feed-ru"), /<g:price>100\.00 USD<\/g:price>/);

  const yacht = admin.find(
    (trip: { slug: string }) => trip.slug === "pricing-v2-yacht",
  );
  const yachtPricing = await call("trip.adminView", yacht.id);
  const [base, one, two] = scenarios.yacht.config.ru.tickets;
  const booking = {
    tripId: yacht.id,
    name: "Preview Guest",
    email: `kt-${randomUUID()}@example.test`,
    phone: "+201003000000",
    date: "2027-03-01",
    adultsCount: 2,
    childrenCount: 0,
    infantsCount: 0,
    bookingLocale: "ru",
    pricingRevision: yachtPricing.pricingRevision,
    dynamicSelection: {
      lines: [
        { ticketId: base!.id, quantity: 2 },
        { ticketId: one!.id, quantity: 1, guests: [0] },
        { ticketId: two!.id, quantity: 1, guests: [1] },
      ],
    },
    expectedTicketTotal: { currency: "USD", cents: 9000 },
  };
  const wrong = await post("tripBooking.createAnonymously", {
    ...booking,
    expectedTicketTotal: { currency: "EUR", cents: 9000 },
  });
  assert.equal(wrong.response.status, 409);
  const booked = await call("tripBooking.createAnonymously", booking, true);
  assert.deepEqual([booked.bookingValue, booked.currency], [90, "USD"]);
  const duplicate = await post("tripBooking.createAnonymously", booking);
  assert.equal(duplicate.response.status, 400);
  const dashboard = await call("tripBooking.adminList");
  const saved = dashboard.find(
    (item: { id: number }) => item.id === booked.bookingId,
  );
  assert.ok(saved);
  assert.deepEqual(
    [
      saved.totalPriceInCents,
      saved.ticketPriceSnapshot.people,
      saved.ticketPriceSnapshot.seats,
    ],
    [9000, 2, 2],
  );
  assert.deepEqual(saved.ticketPriceSnapshot.items[2].guests, [2]);
  await call("tripBooking.adminConfirmBooking", booked.bookingId, true);
  await call("tripBooking.adminMarkAsDoneBooking", booked.bookingId, true);

  const duplicated = await call("trip.adminDuplicate", yacht.id, true);
  try {
    const cloned = await call("trip.adminView", duplicated.tripId);
    assert.notEqual(cloned.slug, yachtPricing.slug);
    assert.match(cloned.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.notEqual(cloned.pricingRevision, yachtPricing.pricingRevision);
    assert.deepEqual(cloned.dynamicPricing, yachtPricing.dynamicPricing);

    await sql`update trips set is_confirmation_required = true where id = ${cloned.id}`;
    const controlled = await call(
      "tripBooking.createAnonymously",
      {
        ...booking,
        tripId: cloned.id,
        pricingRevision: cloned.pricingRevision,
        email: `kt-cancel-failure-${randomUUID()}@example.test`,
      },
      true,
    );
    const pendingId = controlled.bookingId as number;
    // Force the second write to fail after the booking status UPDATE.
    await sql`create or replace function kt_preview_reject_cancel_notification() returns trigger language plpgsql as $$
      begin
        if new.is_cancelled and new.user_id like 'kt-cancel-failure-%@example.test' then
          raise exception 'isolated cancellation rollback test';
        end if;
        return new;
      end $$`;
    try {
      await sql`create trigger kt_preview_cancel_failure before insert on confirm_notifications
        for each row execute function kt_preview_reject_cancel_notification()`;
      const failed = await post("tripBooking.adminCancelBooking", pendingId);
      assert.equal(failed.response.status, 500);
      const [untouched] =
        await sql`select status from trip_bookings where id = ${pendingId}`;
      assert.equal(untouched?.status, "pending");
    } finally {
      await sql`drop trigger if exists kt_preview_cancel_failure on confirm_notifications`;
      await sql`drop function if exists kt_preview_reject_cancel_notification()`;
    }
    await call("tripBooking.adminCancelBooking", pendingId, true);
    await call("tripBooking.adminCancelBooking", pendingId, true);
    const [cancelled] =
      await sql`select status, (select count(*)::int from confirm_notifications
      where trip_booking_id = ${pendingId} and is_cancelled) as notifications from trip_bookings where id = ${pendingId}`;
    assert.deepEqual(
      [cancelled?.status, cancelled?.notifications],
      ["cancelled", 1],
    );
  } finally {
    await call("trip.adminDelete", duplicated.tripId, true);
  }

  const template = {
    ...adminTrip,
    adultPrice: 0,
    childPrice: 0,
    assets: [origin + "/hero1.jpg?type=image"],
    features: adminTrip.features.map(
      ({ featureId }: { featureId: number }) => featureId,
    ),
    tripTypes: adminTrip.tripTypes.map(
      ({ tripTypeId }: { tripTypeId: number }) => tripTypeId,
    ),
    titleTr: "Fiyat testi",
    descriptionTr: "Test turu",
    longDescriptionTr: "<p>Test turu</p>",
    sizeOfTrip: "10 persons",
    pickupPointRu: "",
    pickupPointEn: "",
    pickupPointDe: "",
    pickupPointTr: "",
    placeOfReturnRu: "",
    placeOfReturnEn: "",
    placeOfReturnDe: "",
    placeOfReturnTr: "",
    travelTime: "09:00",
    pricingSystem: undefined,
    isAvailable: true,
    isFeatured: true,
    slug: "pricing-v2-test-" + randomUUID(),
    pricing: scenarios.diving.config,
    activate: false,
  };
  const newTrip = await call("trip.adminCreate", template, true);
  const newDraft = await call("trip.adminView", newTrip.tripId);
  assert.deepEqual(
    [newDraft.pricingSystem, newDraft.isAvailable, newDraft.isFeatured],
    ["dynamic_v2", false, false],
  );
  await call(
    "trip.adminSavePricing",
    {
      id: newTrip.tripId,
      updatedAt: newDraft.updatedAt,
      change: { action: "activate", pricing: scenarios.diving.config },
    },
    true,
  );
  const unpublished = await call("trip.adminView", newTrip.tripId);
  assert.equal(unpublished.isAvailable, false);
  assert.equal(unpublished.legacyPricingSaved, false);
  assert.ok(unpublished.pricingRevision);
  for (const [procedure, input] of [
    ["trip.view", newTrip.tripId],
    ["trip.viewBySlug", template.slug],
  ] as const) {
    const publicView = await call(procedure, input);
    assert.deepEqual(
      [
        publicView.dynamicPricing,
        publicView.dynamicAdvertised,
        publicView.pricingRevision,
      ],
      [null, null, null],
    );
    assert.ok(!("dynamicPricingDraft" in publicView));
  }
  const restoreV2Only = await post("trip.adminSavePricing", {
    id: newTrip.tripId,
    updatedAt: unpublished.updatedAt,
    change: { action: "restore" },
  });
  assert.equal(restoreV2Only.response.status, 400);
  assert.equal(offers(await page("/en/trips/" + template.slug)), undefined);
  await call("trip.adminDelete", newTrip.tripId, true);
} finally {
  adminTrip = await readSwitch();
  if (adminTrip.pricingSystem !== "legacy") {
    await call(
      "trip.adminSavePricing",
      {
        id: switchId,
        updatedAt: adminTrip.updatedAt,
        change: { action: "restore" },
      },
      true,
    );
  }
}

assert.equal(offers(await page(customerPath)).price, "62.50");
assert.equal((await featuredSwitch()).adultTripPriceInCents, 6250);
const legacyClone = await call("trip.adminDuplicate", switchId, true);
try {
  const id = legacyClone.tripId as number;
  const legacyTicketPricing = {
    ru: {
      currency: "USD",
      capacity: 8,
      categories: [
        {
          id: randomUUID(),
          labels: { ru: "Билет" },
          minAge: 0,
          maxAge: null,
          countsForPricing: true,
          countsForCapacity: true,
          rate: { kind: "fixed", price: 30 },
        },
      ],
    },
  };
  const legacyForms = [
    [true, [], null],
    [false, [18000, 10000], null],
    [false, [], legacyTicketPricing],
  ] as const;
  for (const [manualQuote, partyPrices, ticketPricing] of legacyForms) {
    await sql`update trips set adult_trip_price_in_cents = 0, english_adult_trip_price_in_cents = null,
      manual_quote = ${manualQuote}, party_prices_in_cents = ${[...partyPrices]},
      ticket_pricing = ${ticketPricing ? sql.json(ticketPricing) : null} where id = ${id}`;
    const before = await call("trip.adminView", id);
    assert.equal(before.legacyPricingSaved, true);
    await call(
      "trip.adminSavePricing",
      {
        id,
        updatedAt: before.updatedAt,
        change: { action: "activate", pricing: scenarios.group.config },
      },
      true,
    );
    const active = await call("trip.adminView", id);
    await call(
      "trip.adminSavePricing",
      { id, updatedAt: active.updatedAt, change: { action: "restore" } },
      true,
    );
    const restored = await call("trip.adminView", id);
    assert.deepEqual(
      [
        restored.pricingSystem,
        restored.adultTripPriceInCents,
        restored.manualQuote,
        restored.partyPricesInCents,
        restored.ticketPricing,
      ],
      ["legacy", 0, manualQuote, partyPrices, ticketPricing],
    );
  }
} finally {
  await call("trip.adminDelete", legacyClone.tripId, true);
  await sql.end();
}

console.log(
  "Isolated HTTP smoke passed: pricing status, draft, activation, restoration, cache refresh, RU/EN/DE offers, search, feed, guest booking snapshots, same-date guard, transaction rollback and duplicate-notification prevention, legacy provenance, unique duplication, and unpublished pricing privacy.",
);

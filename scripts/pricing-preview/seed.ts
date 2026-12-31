import postgres from "postgres";
import { activatePricing } from "../../src/server/api/dynamic-pricing";
import { scenarios } from "./scenarios";

const url = new URL(process.env.KIWI_PREVIEW_DATABASE_URL ?? "");
if (
  process.env.KIWI_PREVIEW !== "true" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/kt_pricing_v2"
) {
  throw new Error("Seed requires the local KT-PRICING-V2 test database.");
}

const sql = postgres(url.toString(), { max: 1 });
const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

try {
  await sql.begin(async (tx) => {
    const [feature] =
      await tx`insert into trip_features (content_en, content_ru, content_de)
      values ('Guide included', 'Гид включён', 'Reiseleitung inklusive') returning id`;
    const [type] = await tx`insert into trip_type (name_en, name_ru, name_de)
      values ('Preview tours', 'Тестовые туры', 'Testtouren') returning id`;
    await tx`insert into trip_to_feature (trip_id, feature_id) values (1, ${feature!.id})`;
    await tx`insert into trip_to_trip_type (trip_id, trip_type_id) values (1, ${type!.id})`;
    await tx`update trips set dynamic_pricing_draft = ${tx.json(scenarios.group.config)} where slug = 'pricing-v2-switch'`;

    for (const [key, scenario] of Object.entries(scenarios)) {
      const state = activatePricing(scenario.config);
      const privateTour = "private" in scenario;
      const [tour] = await tx`
        insert into trips (
          slug, title_en, title_ru, title_de, description_en, description_ru, description_de,
          long_description_en, long_description_ru, long_description_de, assets_urls, travel_time,
          destination_id, adult_trip_price_in_cents, is_available, is_featured, duration, available_days,
          service_format, is_vip, featured_on_homepage, is_recommended, badge, pricing_system, legacy_pricing_saved,
          dynamic_pricing, dynamic_advertised, pricing_revision
        ) values (
          ${`pricing-v2-${key.toLowerCase()}`}, ${scenario.titles.en!}, ${scenario.titles.ru!}, ${scenario.titles.de!},
          'Isolated Dynamic Tickets V2 pricing example.', 'Тестовый пример гибкого ценообразования.',
          'Beispiel für dynamische Ticketpreise in der Testumgebung.',
          '<p>Test the ticket selection and booking total in this isolated scenario.</p>',
          '<p>Проверьте выбор билетов и итоговую сумму в тестовой среде.</p>',
          '<p>Testen Sie die Ticketauswahl und den Gesamtpreis in der Testumgebung.</p>',
          ${["/hero1.jpg?type=image"]}, '09:00', 1, 0, true, true, '6 hours', ${days},
          ${privateTour ? "private" : "group"}, ${key === "package"}, ${privateTour}, ${key === "yacht"},
          ${key === "group" ? "Wow Price" : null}, ${state.pricingSystem}, false,
          ${tx.json(state.dynamicPricing!)}, ${state.dynamicAdvertised ? tx.json(state.dynamicAdvertised) : null}, ${state.pricingRevision}
        ) returning id`;
      if (key === "group") {
        await tx`insert into reviews (trip_id, user_email, user_full_name, message, rating_value)
          values (${tour!.id}, 'preview-rating@example.test', 'Preview Guest', 'Synthetic review for pricing preview.', 5)`;
      }
      await tx`insert into trip_to_feature (trip_id, feature_id) values (${tour!.id}, ${feature!.id})`;
      await tx`insert into trip_to_trip_type (trip_id, trip_type_id) values (${tour!.id}, ${type!.id})`;
      if (key === "package") {
        await tx`insert into trip_pickup_areas (trip_id, destination_id, usd_cents, eur_cents)
          values (${tour!.id}, 2, 1500, 1200)`;
      }
    }
  });
} finally {
  await sql.end();
}

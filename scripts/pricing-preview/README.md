# KT-PRICING-V2 isolated review

The preview uses the real Karim Tour Dashboard, public trip pages and guest checkout. It binds to localhost and uses synthetic data and placeholder service settings. The launcher creates a disposable copy of the committed branch and adds isolated test access only inside that copy. The application checkout and normal production build always use Clerk. Telegram, email and live tracking are disabled.

## Review on this Mac

- [Dashboard pricing editor](http://localhost:3091/en/dashboard/trips/edit/1#pricing)
- [Dashboard trip filters](http://localhost:3091/en/dashboard/trips)
- [Activation test tour](http://localhost:3091/ru/trips/pricing-v2-switch)
- [Scenario catalog](http://localhost:3091/en/destinations/pricing-lab)
- [Dashboard bookings](http://localhost:3091/en/dashboard/bookings)

On the switch test, open **Dynamic Tickets V2**, then choose **Save Draft** or **Save & Activate**. Reload the customer page to see the published price. **Restore Legacy Pricing** returns the Russian price to $62.50 and retains the V2 draft. The fixture starts with a prepared draft.

| Scenario | Route suffix under `/ru/trips/` | Expected result |
| --- | --- | --- |
| Group tour | `pricing-v2-group` | $70 adult, $40 child, $20 infant with seat, free infant without seat. One of each costs $130 for four travelers and three seats. |
| Private Cairo | `pricing-v2-cairo` | $180, $200, $240 and $280 for one through four travelers. The two-person tier is starred at $100 per person. |
| Vehicles | `pricing-v2-vehicles` | Two quad bikes cost $50 for two through four travelers. |
| Yacht and diving | `pricing-v2-yacht` | Two passengers with one dive for one and two dives for the other cost $90. |
| Alternative programs | `pricing-v2-diving` | Choose Dahab shore diving, Sharm boat diving or a private boat. |
| Group package | `pricing-v2-package` | $200 for the first two, $50 per additional traveler, six maximum. The optional pickup area adds $15 once per booking. |
| Base plus extras | `pricing-v2-cairopackage` | $180 for one, $200 for two, $240 for three and $280 for four. |
| Price on Request | `pricing-v2-quote` | Displays the contact action. |

Replace `/ru/` with `/en/` or `/de/` to review the EUR market. EN and DE share rates and have independent ticket names.

## Recreate the local database

Use a disposable PostgreSQL instance on loopback port 55483. Keep the actual app configuration separate from this environment. The repository’s existing 0033 migration cannot bootstrap a clean PostgreSQL database, so export the verified origin/main baseline schema, load the legacy fixture, and then apply 0059 and 0060.

```sh
baseline="$(mktemp -d /tmp/kt-pricing-baseline.XXXXXX)"
git archive 20fcf3a3e086d336b6b29e6a46dfa00e42f110f6 | tar -xf - -C "$baseline"
ln -s "$PWD/node_modules" "$baseline/node_modules"
(cd "$baseline" && SKIP_ENV_VALIDATION=1 ./node_modules/.bin/drizzle-kit export) > "$baseline/schema.sql"

createdb -h 127.0.0.1 -p 55483 -T template0 -E UTF8 kt_pricing_v2
psql -h 127.0.0.1 -p 55483 -d kt_pricing_v2 -1 -v ON_ERROR_STOP=1 -f "$baseline/schema.sql"
psql -h 127.0.0.1 -p 55483 -d kt_pricing_v2 -1 -v ON_ERROR_STOP=1 -f scripts/pricing-preview/legacy.sql
psql -h 127.0.0.1 -p 55483 -d kt_pricing_v2 -1 -v ON_ERROR_STOP=1 -f drizzle/0059_dynamic_pricing_v2.sql
psql -h 127.0.0.1 -p 55483 -d kt_pricing_v2 -1 -v ON_ERROR_STOP=1 -f drizzle/0060_legacy_pricing_provenance.sql

source scripts/pricing-preview/local-env.sh
node --import tsx scripts/pricing-preview/seed.ts
./scripts/pricing-preview/start-local.sh
```

With the preview running, `node --import tsx scripts/pricing-preview/smoke.ts` checks actual routes, pricing actions and guest booking persistence. It creates synthetic bookings in the isolated database and forces one cancellation-notification write to fail to check transactional rollback. Run `node scripts/pricing-preview/browser-smoke.mjs` for Chrome checks on this Mac. An alternate Chrome binary can be specified with `CHROME_BIN`. For the scenario and existing regression tests, source the preview environment and run these commands.

```sh
node --import tsx --test src/lib/dynamic-pricing.test.ts src/lib/dynamic-pricing-corrections.test.tsx src/server/api/booking-telegram-currency.test.ts src/lib/attribution-tracking.test.ts src/lib/trip-seo/trip-seo.test.ts src/lib/seo/destination-seo-metadata.test.ts
npm run typecheck
```

Migration 0060 records legacy pricing provenance before the first V2 release. This correctly marks every pre-V2 row. Preview databases seeded under the earlier branch can be recreated with these steps, or seeded V2-only fixtures can be marked false explicitly using their known fixture IDs.

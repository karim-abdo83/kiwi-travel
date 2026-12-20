# PR 2: trip slug redirects, removal of /tr and sitemap 404s (karimtor.com)

Week 1 of the December SEO plan. Three tasks, one PR:

1. 301 redirects for 25 Egypt trip slugs with typos (code already written).
2. Remove the Turkish locale (`/tr`) with 301 redirects to `/en`.
3. Remove the URLs that return 404 from the sitemap.

## Working rules

- Do not commit or push. Martin reviews the changes and commits them himself.
- Do not delete files. Renaming is allowed.
- Do not touch the database schema, the migrations or the admin panel.
- Do not touch the German locale (`de`), the header menu, `/private-tours` or the related-tours links. Karim is fixing those in his own PR.
- Do not change anything outside what this spec asks for. If something else is worth fixing, note it at the end of the PR description instead of changing it.
- When done, `pnpm typecheck` and `pnpm build` must pass with no errors.

## Step 0: branch setup (Martin does this, not Claude Code)

Work on the `SEO` branch, which is up to date with `main` on GitHub (it includes the Antalya commit `7527889` and Karim's changes).

1. Pull the remote `SEO` branch so the local copy has Karim's changes (German locale, new header menu). The local clone was last synced at `7527889`.
2. Keep the two working-tree files: `next.config.js` (the `redirects()` block and its import) and `src/lib/seo/slug-redirects.js` (new file). If the pull conflicts on `next.config.js`, keep Karim's version and add the `redirects()` block and its import back.
3. Hand this spec to Claude Code on `SEO`.

## Context

- **Stack:** Next.js 15.5 (App Router) and next-intl 4.12.
- **Locales:** set in `src/i18n/routing.ts`. Before this PR: `en`, `ru`, `tr` and, after Karim's changes, possibly `de`. `en` is the default locale and every URL carries the locale prefix.
- **Redirect of URLs without a locale:** `src/middleware.ts` sends any path without a locale prefix to `/en/...` with a 301.
- **Order of redirects:** `redirects()` in `next.config.js` runs before the middleware. Locale and slug redirects live there, so they never chain with the middleware redirect.
- **Trip slugs:** one `slug` per trip in the database, shared by every locale. One rule per slug covers all locales.
- **Traffic:** almost all organic traffic is Yandex on `/ru`. In Yandex Webmaster, `/tr` had 43 impressions in 14 days. Removing it has no traffic cost.

---

## Safe production rollout

1. Verify the table below against production again. Every ID must still own its old slug, and every new slug must be free. Record the existing deployment ID before promoting the compatibility build.
2. Deploy this PR with `KIWI_ENABLE_TRIP_SLUG_REDIRECTS` unset. Record this deployment ID as the rollback target for subsequent steps. Verify the old and new spellings return 200 for each published tour across EN, RU and DE, with canonical and eligible hreflang URLs built from the stored old slug. Verify that Batumi and Phuket remain in the sitemap wherever eligible and that `/tr/dashboard` still requires authorization.
3. Coordinate the 25 slug-only edits by ID with the SEO specialist. Keep IDs, availability and other fields intact. Once renamed, both spellings still resolve to the same record, and canonicals, hreflang and sitemap use the stored new slug. Recheck ID ownership, publication, links and SEO metadata before proceeding.
4. Set `KIWI_ENABLE_TRIP_SLUG_REDIRECTS=true` for the production build and redeploy the same revision. Verify each published old slug returns one 301 to the new slug and then 200 in EN, RU and DE. Also check old Turkish and unprefixed URLs go directly to the English target, tracking query strings carry through, and the refreshed sitemap has canonical URLs only.
5. If activation fails, promote the flag-off compatibility deployment recorded in step 2. Leave stored slugs in place, so clients that cached a 301 still reach the replacement. Do not use the pre-compatibility deployment after any rename.

### Verified tour IDs and slugs

| ID | Old slug | New slug | Status |
| --- | --- | --- | --- |
| 167 | `cairo-by-bus-0verday-from-hurghada` | `cairo-by-bus-overday-from-hurghada` | Published |
| 496 | `cairo-pyramids-grand-egyptian-museum-mini-group-hurghada-copy` | `cairo-pyramids-grand-egyptian-museum-mini-group-hurghada` | Published |
| 498 | `hurghada-luxor-dendera-2-day-tour-copy` | `hurghada-luxor-dendera-2-day-tour` | Published |
| 322 | `all-in-one-adventure-from-sharm-elsheiakh` | `all-in-one-adventure-from-sharm-el-sheikh` | Published |
| 202 | `nationa-park-ras-mohamed-from-sharm` | `national-park-ras-mohamed-from-sharm` | Published |
| 499 | `sharm-sea-rush-vip-speedboat-water-sports-copy` | `sharm-sea-rush-vip-speedboat-water-sports` | Published |
| 368 | `jeep-safari-adventure-in-marsa-alam-` | `jeep-safari-adventure-in-marsa-alam` | Published |
| 172 | `cairo-by-bus-0verday-from-marsa-alam` | `cairo-by-bus-overday-from-marsa-alam` | Published |
| 297 | `cairo-day-tour-pyramids-sphainx-egyaptian-museum` | `cairo-day-tour-pyramids-sphinx-egyptian-museum` | Published |
| 203 | `nationa-park-ras-mohamed-from-dahab` | `national-park-ras-mohamed-from-dahab` | Published |
| 191 | `2-day-cairo--alexandria-tour-by-bus-from-dahab` | `2-day-cairo-alexandria-tour-by-bus-from-dahab` | Published |
| 170 | `cairo-by-bus-0verday-from-safaga` | `cairo-by-bus-overday-from-safaga` | Published |
| 400 | `-nemo-island-sea-trip-from-safaga` | `nemo-island-sea-trip-from-safaga` | Unpublished |
| 328 | `eden-island-day-trip-from-sahl-hashish` | `eden-island-day-trip-from-sahl-hasheesh` | Published |
| 338 | `all-in-one-excursion-from-sal-hasheesh` | `all-in-one-excursion-from-sahl-hasheesh` | Published |
| 397 | `nemo-island-sea-trip-from-sal-hasheesh` | `nemo-island-sea-trip-from-sahl-hasheesh` | Unpublished |
| 431 | `swimming-with-dolphins-in-hurghada-from-sah-hasheesh` | `swimming-with-dolphins-in-hurghada-from-sahl-hasheesh` | Published |
| 188 | `luxordendara-day-trip-from-sahl-hasheesh` | `luxor-dendara-day-trip-from-sahl-hasheesh` | Published |
| 171 | `cairo-by-bus-0verday-from-sahl-hasheesh` | `cairo-by-bus-overday-from-sahl-hasheesh` | Published |
| 517 | `sahl-hasheesh-luxor-dendera-2-day-tour-copy` | `sahl-hasheesh-luxor-dendera-2-day-tour` | Published |
| 422 | `family-safari-tour-from-makdi` | `family-safari-tour-from-makadi` | Published |
| 168 | `cairo-by-bus-0verday-from-makadi` | `cairo-by-bus-overday-from-makadi` | Published |
| 423 | `family-safari-tour-from-elgoun` | `family-safari-tour-from-elgouna` | Published |
| 169 | `cairo-by-bus-0verday-from-elgouna` | `cairo-by-bus-overday-from-elgouna` | Published |
| 518 | `el-gouna-luxor-dendera-2-day-tour-copy` | `el-gouna-luxor-dendera-2-day-tour` | Published |

## Routing and sitemap notes

- Public `/tr` URLs redirect permanently to English. Turkish dashboard routes remain protected by Clerk, and stored Turkish content remains available in the dashboard.
- The sitemap checks normalized destination paths. Legacy database slugs for Batumi and Phuket resolve through `destinationHref` and remain eligible. German translation eligibility still applies.
- The trip detail page uses the stored slug for canonical and hreflang tags. Both spellings resolve throughout the rollout, with a single canonical sitemap entry per eligible locale.
- The 301-enabled build checks the configured database before emitting redirects. Every target must belong to its verified ID, and all old slugs must be vacant.

## Out of scope

- German locale, header menu, `/private-tours`, related-tours links (Karim).
- Renaming the four slugs with traffic (Egypt low season).
- Turkey destinations and trips: they stay published in `en` and `ru`. Only the Turkish language goes.
- Content, titles and meta descriptions (weeks 2 and 3 of the plan).

## Verification

Run `pnpm build && pnpm start` locally and check with `curl -sI`:

| Request | Expected |
| --- | --- |
| `/ru/trips/cairo-by-bus-0verday-from-hurghada` | 301 → `/ru/trips/cairo-by-bus-overday-from-hurghada` |
| `/en/trips/family-safari-tour-from-makdi` | 301 → `/en/trips/family-safari-tour-from-makadi` |
| `/tr/trips/family-safari-tour-from-makdi` | 301 → `/en/trips/family-safari-tour-from-makadi` (one hop) |
| `/trips/family-safari-tour-from-makdi` | 301 → `/en/trips/family-safari-tour-from-makadi` (one hop) |
| `/tr` | 301 → `/en` |
| `/tr/destinations/hurghada-day-tours` | 301 → `/en/destinations/hurghada-day-tours` |
| `/ru/trips/jerusalem-from-sharm-elsheiakh` | 200, no redirect |
| `/ru/destinations/hurghada-day-tours` | 200 |

Then check:

- `/sitemap.xml` has no `/tr/` URL, no `hreflang="tr"`, no `batumi` and no `%20`.
- The HTML of `/ru/trips/petra-jordan-day-trip-from-sharm` has no `hreflang="tr"`.
- The language switcher shows no Turkish option.
- `pnpm typecheck` passes.

Both spellings must resolve before any database rename or 301 activation.

## PR description checklist

- Deploy order for the slug renames (Task 1).
- Cause of the two sitemap 404s, and the records skipped by the slug pattern (Task 3).
- Dead `tr` branches left in components (Task 2.6).

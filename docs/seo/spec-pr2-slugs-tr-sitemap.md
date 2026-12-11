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

## Task 1: trip slug redirects

Already implemented in `src/lib/seo/slug-redirects.js` and wired into `next.config.js`.

- `tripSlugRedirects`: map of 25 old slugs to new slugs (Egypt only). Each old slug has 12 or fewer Yandex impressions in 14 days.
- Four slugs with real traffic are left out on purpose, listed in the file header (`jerusalem-from-sharm-elsheiakh`, `eden-island-day-trip-from-hurghad`, `mosess-mount-from-dahab`, `mosess-mount-from-sharm`). Do not add them.
- `buildRedirects()` returns, for each old slug: the live-locale rule, one rule per removed locale that goes straight to the target locale and new slug, and the rule without a locale. Then the catch-all rules for removed locales (Task 2).

### What to do

1. Open `src/i18n/routing.ts` after Task 2 and set `LIVE_LOCALES` in `slug-redirects.js` to exactly the same list. If `routing.locales` includes `de`, `LIVE_LOCALES` must be `["en", "ru", "de"]`.
2. Do not change the slug map.

### Deploy order (for the PR description)

The rules point to the new slugs. Right after this PR is deployed to production, Martin renames the 25 slugs in the dashboard. Until then the old URLs redirect to a 404. Before renaming the five `-copy` slugs, check in the dashboard that the target slug is not already taken by another trip.

---

## Task 2: remove the Turkish locale (`/tr`)

Karim will remove Turkish from the site. Pages under `/tr` are indexed, so the locale is removed with 301 redirects to `/en`, not left to return 404.

### 2.1 Redirects

Already covered by `REMOVED_LOCALES = { tr: "en" }` in `slug-redirects.js`: `/tr` → `/en` and `/tr/:path*` → `/en/:path*`, 301. Nothing to add.

### 2.2 `src/i18n/routing.ts`

Remove `"tr"` from `locales`. Keep every other locale as it is in `main`.

### 2.3 `src/lib/seo/alternates.ts`

`availableLocales()` returns `"tr"` when the Turkish field is filled. After 2.2 that no longer type-checks and would put `/tr` URLs back in hreflang and the sitemap.

- Make it return only locales that are in `routing.locales`.
- If `main` already changed this function for `de`, keep Karim's `de` logic and only take `tr` out.

### 2.4 `isUntranslated` checks

`src/app/[locale]/(main)/trips/[slug]/page.tsx` and `src/app/[locale]/(main)/destinations/[slug]/page.tsx` compute `isUntranslated = locale === "tr" && ...`. With `tr` gone it is always false. Leave the code as is, unless TypeScript errors; then simplify to the minimum that compiles without changing behaviour for the live locales.

### 2.5 Language switcher

`src/app/[locale]/(main)/_components/language-toggle.tsx`: remove the `Türkçe` item. If `main` builds the list from `routing.locales`, no change is needed.

### 2.6 Leave alone

- `messages/tr.json` (do not delete).
- The Clerk `trTR` localization in `src/app/[locale]/providers.tsx`.
- `"tr"` branches in components (`locale === "tr" ? ...`). They are dead code now. List them in the PR description for a later cleanup.
- The `/tr/...` entries in `isAdminRoute`, `isBookingsRoute` and the middleware `matcher`.

---

## Task 3: sitemap URLs that return 404

The SE Ranking audit of 4 Dec 2026 lists these sitemap URLs as 404 in every locale:

- `/{locale}/destinations/batumi-day-tours`
- `/{locale}/destinations/phuket%20day%20tours` (slug with spaces)

### What to do

1. Find why each one 404s. Read the destination page (`destinations/[slug]/page.tsx`, `notFound()` at about line 70) and the query it uses, and compare with what `api.destination.list` returns to the sitemap. Write the cause in the PR description.
2. In `src/app/sitemap.ts`, only include a destination when the page would render it: apply the same conditions the page applies (for example a published flag, or a country that exists), not just "exists in the table".
3. In `src/app/sitemap.ts`, skip any trip or destination whose slug does not match `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`. Log nothing; just skip it.
4. List in the PR description every record skipped by step 3, so Martin can fix the slug in the dashboard.

---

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

The new slugs return 404 until Martin renames them in the dashboard. That is expected.

## PR description checklist

- Deploy order for the slug renames (Task 1).
- Cause of the two sitemap 404s, and the records skipped by the slug pattern (Task 3).
- Dead `tr` branches left in components (Task 2.6).

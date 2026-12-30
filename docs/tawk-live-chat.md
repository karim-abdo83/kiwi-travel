# Tawk.to live chat operations

The integration is controlled by `NEXT_PUBLIC_TAWK_ENABLED`. Set it to `true` to enable Tawk.to on public localized pages. Leave it unset or set it to `false` to disable the integration without changing WhatsApp, Telegram, MAX, booking, or SEO code. Redeploy the affected environment after changing the variable.

The locale mapping is Russian to `1kauvu5hr`, English to `1kaurqqqm`, German to `1kb3gqcjk`, and Turkish to the temporary English fallback. The public Property ID is `6b329f14f20dce43c3271f28`.

The script is loaded lazily once. Locale navigation requests a switch through Tawk.to's `switchWidget` API. Dashboard managed appearance, translated widget text, agent availability, consent, attachments, ratings, and transcripts remain managed in Tawk.to.

Analytics events pushed to the existing `dataLayer` and Yandex Metrica are `live_chat_open`, `live_chat_started`, and `live_chat_offline_submit`. Review the existing GTM and Yandex consent configuration before enabling this integration in production.

## Rollback

1. Set `NEXT_PUBLIC_TAWK_ENABLED=false` in the affected Vercel environment.
2. Redeploy that environment.
3. Confirm no `embed.tawk.to` request or Tawk widget appears on a public page.

To re-enable, set the variable to `true`, redeploy, and verify one correctly localized widget on RU, EN, DE, and TR pages.

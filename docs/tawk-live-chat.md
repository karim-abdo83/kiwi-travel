# Tawk.to live chat operations

The integration is controlled by `NEXT_PUBLIC_TAWK_ENABLED`. Set it to `true` to enable Tawk.to on public localized pages. Leave it unset or set it to `false` to disable the integration without changing WhatsApp, Telegram, MAX, booking, or SEO code. Redeploy the affected environment after changing the variable.

The locale mapping is Russian to `1kauvu5hr`, English to `1kaurqqqm`, German to `1kb3gqcjk`, and Turkish to the temporary English fallback (`1kaurqqqm`). The public Property ID is `6b329f14f20dce43c3271f28`.

## Lifecycle & conversation continuity

- The `embed.tawk.to` loader script is injected once imperatively into `document.head` after `window.load` and is never remounted by React `[locale]` layout transitions.
- `Tawk_API.customStyle` is set once before script injection (`position: "br"`, `zIndex: 40`) so all locales sit bottom-right above page content and `ContactsSidebar` (`z-30`) while remaining below booking modals, drawers, popovers, and the sticky header (`z-50`).
- Because Tawk.to `switchWidget` tears down the active widget session, locale widget switching is **deferred** whenever a chat window is maximized or a conversation is ongoing (`isChatOngoing()` / `isChatMaximized()`). Once the chat ends and is minimized, the widget switches to the current locale.
- For isolated Preview testing while production widgets remain hidden in the Tawk.to dashboard, set `TAWK_PREVIEW_FORCE_SHOW=true` on the Preview branch only. This calls `Tawk_API.showWidget()` exclusively on non-production hosts and never affects `karimtor.com`.

## Analytics

Analytics events pushed to the existing `dataLayer` and Yandex Metrica are `live_chat_open`, `live_chat_started`, and `live_chat_offline_submit`. Review the existing GTM and Yandex consent configuration before enabling this integration in production.

## Required Tawk.to dashboard settings (before reactivating production)

1. **Disable intrusive welcome popup & suggested replies:** Administration → Settings → Triggers → disable **`Welcome message`** (`Basic - Site Notification`).
2. **Disable message preview bubbles:** For all three widgets (`Karim Tour - EN`, `Karim Tour - RU`, `Karim Tour - DE`) under Administration → Channels → Chat Widget → Notification Settings, check **Disable message preview on desktop** and **Disable message preview on mobile** (keep sound & agent notifications enabled).
3. **Disable Attention Grabber:** Under Widget Appearance for `Karim Tour - RU` and `Karim Tour - DE`, turn **Attention Grabber** OFF.
4. **Align EN widget position:** Under Widget Appearance for `Karim Tour - EN`, set desktop & mobile position to **bottom-right**.
5. **Reactivate production only after approval:** Uncheck **Hide on desktop** and **Hide on mobile** across EN, RU, and DE consistently.

## Rollback

1. Set `NEXT_PUBLIC_TAWK_ENABLED=false` in the affected Vercel environment.
2. Redeploy that environment.
3. Confirm no `embed.tawk.to` request or Tawk widget appears on a public page.

To re-enable, set the variable to `true`, redeploy, and verify one correctly localized widget on RU, EN, DE, and TR pages.

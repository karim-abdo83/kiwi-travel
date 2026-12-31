# Unified customer WhatsApp rollback

Current shared WhatsApp destination: `https://wa.me/79645056936`.
Previous Turkish destination: `https://wa.me/905352699881`.

To restore the previous destination, change `WHATSAPP_HREF` in `src/lib/contact.ts` to the Turkish URL. To restore locale-specific routing, reinstate the previous locale condition from Git history in the shared helper and pass locale at each customer contact link.

Keep ordinary telephone links and Telegram destinations unchanged.

# KT-PRICING-V2 integration flag

Before KT-PRICING-V2 production deployment, integrate the unified WhatsApp commit from `codex/unified-whatsapp` into the pricing branch. Resolve any overlapping customer contact links to use `WHATSAPP_HREF` from `src/lib/contact.ts`. Preserve pricing, booking and tracking changes from the pricing branch. This WhatsApp branch must not be deployed independently without Karim's approval.

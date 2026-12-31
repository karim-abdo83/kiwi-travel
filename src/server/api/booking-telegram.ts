import type { quoteDynamic } from "@/lib/dynamic-pricing";
import { pricingLabels } from "@/lib/dynamic-pricing-labels";
import { pickupLabels, type PickupSnapshot } from "@/lib/pickup-pricing";

export type BookingNotificationLocale = "ru" | "en" | "de";
export type TelegramTargetGroup = "ru" | "international";
export type BookingCurrency = "USD" | "EUR";

export interface TelegramRoutingConfig {
  botToken?: string | null;
  ruChatId?: string | null;
  legacyAdminChatId?: string | null;
  internationalChatId?: string | null;
  legacyEnglishChatId?: string | null;
}

export interface AuthoritativeLocaleInput {
  bookingLocale?: string | null;
  pricingLocale?: string | null;
  referer?: string | null;
  attribution?: string | null;
}

export interface StoredBookingLocaleSource {
  ticketPriceSnapshot?: { locale?: string | null } | null;
  lastLandingPage?: string | null;
  currentLandingPage?: string | null;
  firstLandingPage?: string | null;
  originalLandingPage?: string | null;
}

export interface BookingTelegramPayload {
  locale: BookingNotificationLocale;
  bookingId: number;
  tripId: number;
  tripSlug: string;
  tripTitleRu: string;
  tripTitleEn: string;
  tripTitleDe?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  hotelNameAddress?: string | null;
  roomNumberOrSpecialRequests?: string | null;
  bookingDate: string;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  totalPriceInCents: number;
  currency: BookingCurrency;
  pickupSnapshot?: PickupSnapshot | null;
  tickets?: NonNullable<ReturnType<typeof quoteDynamic>>;
  appUrl: string;
}

export type TelegramTargetResolution =
  | {
      ok: true;
      group: TelegramTargetGroup;
      chatId: string;
      chatIdSource: string;
      language: "ru" | "en";
      originalLocale: BookingNotificationLocale;
    }
  | {
      ok: false;
      reason:
        | "missing_locale"
        | "missing_ru_chat_id"
        | "missing_international_chat_id"
        | "duplicate_group_chat_id";
      errorMessage: string;
    };

export type TelegramDispatchResult =
  | {
      sent: true;
      group: TelegramTargetGroup;
      language: "ru" | "en";
      originalLocale: BookingNotificationLocale;
      chatIdSource: string;
    }
  | {
      sent: false;
      skipped?: boolean;
      reason:
        | "notifications_disabled"
        | "missing_locale"
        | "missing_ru_chat_id"
        | "missing_international_chat_id"
        | "duplicate_group_chat_id"
        | "missing_bot_token"
        | "telegram_api_error"
        | "telegram_fetch_error";
      errorMessage: string;
    };

export function normalizeBookingLocale(
  value: string | null | undefined,
): BookingNotificationLocale | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "ru" || normalized === "en" || normalized === "de") {
    return normalized;
  }
  return null;
}

export function parseLocaleFromPath(
  pathOrUrl: string | null | undefined,
): BookingNotificationLocale | null {
  if (!pathOrUrl) return null;
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return null;

  let pathname = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      return null;
    }
  }

  const match = /^\/(ru|en|de)(?:\/|$|\?)/i.exec(pathname);
  return match?.[1] ? normalizeBookingLocale(match[1]) : null;
}

function parseLocaleFromAttributionJson(
  rawAttribution: string | null | undefined,
): BookingNotificationLocale | null {
  if (!rawAttribution) return null;
  try {
    const parsed = JSON.parse(rawAttribution) as Record<string, unknown>;
    const candidates = [
      parsed.lastLandingPage,
      parsed.latestLandingPage,
      parsed.currentLandingPage,
      parsed.originalLandingPage,
      parsed.firstLandingPage,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === "string") {
        const parsedLocale = parseLocaleFromPath(candidate);
        if (parsedLocale) return parsedLocale;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Resolves the authoritative booking locale without relying on next-intl's
 * getLocale() inside /api/trpc/* (where middleware bypasses i18n and defaults to "en").
 * Returns null when no supported booking locale (ru | en | de) can be determined.
 */
export function resolveAuthoritativeBookingLocale(
  input: AuthoritativeLocaleInput,
): BookingNotificationLocale | null {
  return (
    normalizeBookingLocale(input.bookingLocale) ??
    normalizeBookingLocale(input.pricingLocale) ??
    parseLocaleFromPath(input.referer) ??
    parseLocaleFromAttributionJson(input.attribution)
  );
}

export function resolveStoredBookingLocale(
  booking: StoredBookingLocaleSource | null | undefined,
): BookingNotificationLocale | null {
  if (!booking) return null;
  return (
    normalizeBookingLocale(booking.ticketPriceSnapshot?.locale) ??
    parseLocaleFromPath(booking.lastLandingPage) ??
    parseLocaleFromPath(booking.currentLandingPage) ??
    parseLocaleFromPath(booking.firstLandingPage) ??
    parseLocaleFromPath(booking.originalLandingPage)
  );
}

export function resolveTelegramTarget(
  locale: string | null | undefined,
  config: TelegramRoutingConfig,
): TelegramTargetResolution {
  const normalizedLocale = normalizeBookingLocale(locale);
  if (!normalizedLocale) {
    return {
      ok: false,
      reason: "missing_locale",
      errorMessage: `Missing or unsupported booking locale ("${locale ?? ""}"); notification was not sent to avoid wrong-group routing.`,
    };
  }

  const ruChatId = config.ruChatId?.trim() || config.legacyAdminChatId?.trim() || "";
  const ruSource = config.ruChatId?.trim()
    ? "TELEGRAM_RU_CHAT_ID"
    : "TELEGRAM_ADMIN_CHAT_ID";

  const internationalChatId =
    config.internationalChatId?.trim() ||
    config.legacyEnglishChatId?.trim() ||
    "";
  const internationalSource = config.internationalChatId?.trim()
    ? "TELEGRAM_INTERNATIONAL_CHAT_ID"
    : "TELEGRAM_ENGLISH_BOOKINGS_CHAT_ID";

  if (ruChatId && internationalChatId && ruChatId === internationalChatId) {
    return {
      ok: false,
      reason: "duplicate_group_chat_id",
      errorMessage:
        "Russian and International Telegram Chat IDs resolve to the same chat; refusing to send to prevent cross-group routing.",
    };
  }

  if (normalizedLocale === "ru") {
    if (!ruChatId) {
      return {
        ok: false,
        reason: "missing_ru_chat_id",
        errorMessage:
          "Missing Russian Telegram Chat ID (set TELEGRAM_RU_CHAT_ID or TELEGRAM_ADMIN_CHAT_ID); Russian booking notification was not sent.",
      };
    }

    return {
      ok: true,
      group: "ru",
      chatId: ruChatId,
      chatIdSource: ruSource,
      language: "ru",
      originalLocale: "ru",
    };
  }

  if (!internationalChatId) {
    return {
      ok: false,
      reason: "missing_international_chat_id",
      errorMessage:
        "Missing International Telegram Chat ID (set TELEGRAM_INTERNATIONAL_CHAT_ID or TELEGRAM_ENGLISH_BOOKINGS_CHAT_ID); international booking notification was not sent.",
    };
  }

  return {
    ok: true,
    group: "international",
    chatId: internationalChatId,
    chatIdSource: internationalSource,
    language: "en",
    originalLocale: normalizedLocale,
  };
}

export function escapeTelegramHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function formatBookingAmount(
  totalPriceInCents: number,
  currency: BookingCurrency,
): string {
  const symbol = currency === "EUR" ? "€" : "$";
  const amount = totalPriceInCents / 100;
  const formatted = Number.isInteger(amount)
    ? String(amount)
    : amount.toFixed(2);
  return `${symbol}${formatted} (${currency})`;
}

function formatPickupTelegramLine(
  pickup: PickupSnapshot | null | undefined,
  language: "ru" | "en",
): string {
  if (!pickup) return "";
  const label = escapeTelegramHtml(pickup.label);
  return `\n📍 <b>${pickupLabels(language).area}:</b> ${label} (${(pickup.feeInCents / 100).toFixed(2)} ${pickup.currency})`;
}

export function buildBookingTelegramMessage(
  payload: BookingTelegramPayload,
): string {
  const baseUrl = payload.appUrl.replace(/\/$/, "");
  const bookingLink = `${baseUrl}/dashboard/bookings`;
  const tripLink = `${baseUrl}/${payload.locale}/trips/${payload.tripSlug}`;
  const formattedTotal = formatBookingAmount(
    payload.totalPriceInCents,
    payload.currency,
  );

  const tickets = payload.tickets;
  const ticketDetails = (language: "ru" | "en") => {
    if (!tickets) return "";
    const labels = pricingLabels(language);
    const lines = tickets.items.slice(0, 10).map((item) => {
      const name = item.labels[language] || item.label;
      const guests = item.guests?.slice(0, 10).join(", ");
      const assignment = guests ? ` · ${labels.guest} ${guests}${item.guests!.length > 10 ? "…" : ""}` : "";
      return `${item.quantity} × ${escapeTelegramHtml(name)}${assignment} · ${formatBookingAmount(item.subtotalInCents, tickets.currency)}`;
    });
    if (tickets.items.length > 10) lines.push("…");
    return `👥 <b>${labels.travelers}:</b> ${tickets.people} · <b>${labels.seats}:</b> ${tickets.seats}\n${lines.join("\n")}`;
  };

  if (payload.locale === "ru") {
    const tripTitle = escapeTelegramHtml(
      payload.tripTitleRu || payload.tripTitleEn,
    );
    const client = escapeTelegramHtml(payload.customerName || "Guest");
    const email = escapeTelegramHtml(payload.customerEmail || "Не указан");
    const phone = escapeTelegramHtml(payload.customerPhone);
    const hotel = escapeTelegramHtml(payload.hotelNameAddress || "Не указан");
    const room = escapeTelegramHtml(
      payload.roomNumberOrSpecialRequests || "Не указан",
    );

    return `🧾 <b>Новая бронь</b>
🆔 <b>Booking ID:</b> ${payload.bookingId}
🎟️ <b>Trip ID:</b> ${payload.tripId}
👤 <b>Клиент:</b> ${client}
📧 <b>Email:</b> ${email}
📞 <b>Телефон:</b> ${phone}
🏨 <b>Отель:</b> ${hotel}
🚪 <b>Номер комнаты:</b> ${room}
🎫 <b>Тур:</b> ${tripTitle}
📅 <b>Дата:</b> ${escapeTelegramHtml(payload.bookingDate)}
${tickets ? ticketDetails("ru") : `👨 <b>Взрослые:</b> ${payload.adultsCount}
👧 <b>Дети:</b> ${payload.childrenCount}
👶 <b>Младенцы:</b> ${payload.infantsCount}`}
💰 <b>Сумма:</b> ${formattedTotal}${formatPickupTelegramLine(payload.pickupSnapshot, "ru")}
💳 <b>Оплата:</b> Наличные
🔗 <a href="${bookingLink}">Открыть в админке</a>
🌍 <a href="${tripLink}">Ссылка на тур</a>`;
  }

  const tripTitle = escapeTelegramHtml(
    payload.tripTitleEn || payload.tripTitleDe || payload.tripTitleRu,
  );
  const client = escapeTelegramHtml(payload.customerName || "Guest");
  const email = escapeTelegramHtml(payload.customerEmail || "Not provided");
  const phone = escapeTelegramHtml(payload.customerPhone);
  const hotel = escapeTelegramHtml(payload.hotelNameAddress || "Not provided");
  const room = escapeTelegramHtml(
    payload.roomNumberOrSpecialRequests || "Not provided",
  );
  const originalLocaleLabel = payload.locale.toUpperCase();

  return `🧾 <b>New booking</b>
🆔 <b>Booking ID:</b> ${payload.bookingId}
🎟️ <b>Trip ID:</b> ${payload.tripId}
🌐 <b>Locale:</b> ${originalLocaleLabel}
👤 <b>Client:</b> ${client}
📧 <b>Email:</b> ${email}
📞 <b>Phone:</b> ${phone}
🏨 <b>Hotel:</b> ${hotel}
🚪 <b>Room / Special Requests:</b> ${room}
🎫 <b>Trip:</b> ${tripTitle}
📅 <b>Date:</b> ${escapeTelegramHtml(payload.bookingDate)}
${tickets ? ticketDetails("en") : `👨 <b>Adults:</b> ${payload.adultsCount}
👧 <b>Children:</b> ${payload.childrenCount}
👶 <b>Infants:</b> ${payload.infantsCount}`}
💰 <b>Total:</b> ${formattedTotal}${formatPickupTelegramLine(payload.pickupSnapshot, "en")}
💳 <b>Payment:</b> Cash
🔗 <a href="${bookingLink}">Open in dashboard</a>
🌍 <a href="${tripLink}">Trip link</a>`;
}

export function buildBookingDoneTelegramMessage({
  bookingId,
  locale,
  appUrl,
}: {
  bookingId: number;
  locale: BookingNotificationLocale;
  appUrl: string;
}): string {
  const baseUrl = appUrl.replace(/\/$/, "");
  const bookingLink = `${baseUrl}/${locale}/bookings/${bookingId}`;
  if (locale === "ru") {
    return `✅ <b>Бронь выполнена</b>\n🆔 <b>Booking ID:</b> ${bookingId}\n🔗 <a href="${bookingLink}">Открыть бронь</a>`;
  }
  return `✅ <b>Booking marked as done</b>\n🆔 <b>Booking ID:</b> ${bookingId}\n🌐 <b>Locale:</b> ${locale.toUpperCase()}\n🔗 <a href="${bookingLink}">View booking</a>`;
}

export async function dispatchBookingTelegramNotification({
  locale,
  message,
  config,
  fetchImpl = fetch,
  notificationsDisabled = false,
  logger = console,
}: {
  locale: string | null | undefined;
  message: string;
  config: TelegramRoutingConfig;
  fetchImpl?: typeof fetch;
  notificationsDisabled?: boolean;
  logger?: Pick<Console, "log" | "warn" | "error">;
}): Promise<TelegramDispatchResult> {
  if (notificationsDisabled) {
    return {
      sent: false,
      skipped: true,
      reason: "notifications_disabled",
      errorMessage: "Booking notifications are disabled in this environment.",
    };
  }

  const target = resolveTelegramTarget(locale, config);
  if (!target.ok) {
    logger.error(`❌ Telegram routing error: ${target.errorMessage}`);
    return {
      sent: false,
      reason: target.reason,
      errorMessage: target.errorMessage,
    };
  }

  const botToken = config.botToken?.trim();
  if (!botToken) {
    const errorMessage =
      "TELEGRAM_BOT_TOKEN is missing; Telegram booking notification was not sent.";
    logger.error(`❌ Telegram config error: ${errorMessage}`);
    return {
      sent: false,
      reason: "missing_bot_token",
      errorMessage,
    };
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: target.chatId,
        text: message,
        parse_mode: "HTML",
      }),
    });

    if (!res.ok) {
      const responseText = await res.text();
      const errorMessage = `Telegram API returned HTTP ${res.status} for ${target.group} group (${target.chatIdSource}): ${responseText}`;
      logger.error(`❌ ${errorMessage}`);
      return {
        sent: false,
        reason: "telegram_api_error",
        errorMessage,
      };
    }

    logger.log(
      `📨 Sent Telegram booking notification to ${target.group} group (${target.chatIdSource}, locale=${target.originalLocale})`,
    );
    return {
      sent: true,
      group: target.group,
      language: target.language,
      originalLocale: target.originalLocale,
      chatIdSource: target.chatIdSource,
    };
  } catch (err) {
    const errorDetail = err instanceof Error ? err.message : "Unknown error";
    const errorMessage = `Telegram request failed for ${target.group} group (${target.chatIdSource}): ${errorDetail}`;
    logger.error(`❌ ${errorMessage}`);
    return {
      sent: false,
      reason: "telegram_fetch_error",
      errorMessage,
    };
  }
}

#!/usr/bin/env node
/**
 * Controlled synthetic Telegram routing verification for Karim Tour.
 *
 * - Contains ZERO real customer data and creates ZERO database bookings.
 * - Defaults to DRY RUN (no network requests).
 * - Only sends live synthetic verification messages during authorized release
 *   verification when invoked with BOTH `--send` AND `--confirm-release-verification`.
 * - Never prints bot tokens or secrets.
 */

const args = new Set(process.argv.slice(2));
const sendLive =
  args.has("--send") && args.has("--confirm-release-verification");

const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
const ruChatId =
  process.env.TELEGRAM_RU_CHAT_ID?.trim() ||
  process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() ||
  "";
const ruSource = process.env.TELEGRAM_RU_CHAT_ID?.trim()
  ? "TELEGRAM_RU_CHAT_ID"
  : "TELEGRAM_ADMIN_CHAT_ID";
const internationalChatId =
  process.env.TELEGRAM_INTERNATIONAL_CHAT_ID?.trim() ||
  process.env.TELEGRAM_ENGLISH_BOOKINGS_CHAT_ID?.trim() ||
  "";
const internationalSource = process.env.TELEGRAM_INTERNATIONAL_CHAT_ID?.trim()
  ? "TELEGRAM_INTERNATIONAL_CHAT_ID"
  : "TELEGRAM_ENGLISH_BOOKINGS_CHAT_ID";

function maskChatId(id) {
  if (!id) return "<MISSING>";
  if (id.length <= 6) return "***";
  return `${id.slice(0, 4)}***${id.slice(-3)}`;
}

const timestamp = new Date().toISOString();
const syntheticCases = [
  {
    name: "RU_SYNTHETIC_CHECK",
    locale: "ru",
    group: "ru",
    chatId: ruChatId,
    chatIdSource: ruSource,
    text: `🧪 <b>[SYNTHETIC TEST — NO CUSTOMER DATA]</b>
🧾 <b>Тестовая проверка маршрутизации (RU → USD)</b>
🌐 <b>Локаль:</b> RU
💰 <b>Тестовая сумма:</b> $100 (USD)
🕒 <b>Время (UTC):</b> ${timestamp}
ℹ️ Синтетический тест доставки в русскую группу бронирований. Бронь в базе не создавалась.`,
  },
  {
    name: "EN_SYNTHETIC_CHECK",
    locale: "en",
    group: "international",
    chatId: internationalChatId,
    chatIdSource: internationalSource,
    text: `🧪 <b>[SYNTHETIC TEST — NO CUSTOMER DATA]</b>
🧾 <b>Routing verification test (EN → EUR)</b>
🌐 <b>Locale:</b> EN
💰 <b>Test Total:</b> €90 (EUR)
🕒 <b>Timestamp (UTC):</b> ${timestamp}
ℹ️ Synthetic delivery test for the International booking group. No database booking was created.`,
  },
  {
    name: "DE_SYNTHETIC_CHECK",
    locale: "de",
    group: "international",
    chatId: internationalChatId,
    chatIdSource: internationalSource,
    text: `🧪 <b>[SYNTHETIC TEST — NO CUSTOMER DATA]</b>
🧾 <b>Routing verification test (DE → EUR, English message)</b>
🌐 <b>Locale:</b> DE
💰 <b>Test Total:</b> €90 (EUR)
🕒 <b>Timestamp (UTC):</b> ${timestamp}
ℹ️ Synthetic delivery test for the International booking group preserving DE locale. No database booking was created.`,
  },
];

console.log(`Mode: ${sendLive ? "LIVE RELEASE VERIFICATION SEND" : "DRY RUN (no network requests)"}`);
console.log(`RU target (${ruSource}): ${maskChatId(ruChatId)}`);
console.log(`International target (${internationalSource}): ${maskChatId(internationalChatId)}`);

if (ruChatId && internationalChatId && ruChatId === internationalChatId) {
  console.error("❌ ERROR: Russian and International Chat IDs are identical. Aborting.");
  process.exit(1);
}

if (!sendLive) {
  for (const item of syntheticCases) {
    console.log(`\n--- ${item.name} -> ${item.group} (${item.chatIdSource}: ${maskChatId(item.chatId)}) ---`);
    console.log(item.text);
  }
  console.log("\nDry run complete. Pass --send --confirm-release-verification during authorized release verification.");
  process.exit(0);
}

if (!botToken || !ruChatId || !internationalChatId) {
  console.error(
    "❌ ERROR: Missing required env vars for live verification (need TELEGRAM_BOT_TOKEN, RU chat ID, and International chat ID).",
  );
  process.exit(1);
}

async function checkChatAccess(label, chatId) {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/getChat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(`getChat failed for ${label}: ${data.description || res.status}`);
  }
  console.log(`✅ Bot can access ${label} group (type=${data.result.type}, title="${data.result.title || "N/A"}")`);
}

await checkChatAccess("Russian", ruChatId);
await checkChatAccess("International", internationalChatId);

for (const item of syntheticCases) {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: item.chatId,
      text: item.text,
      parse_mode: "HTML",
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    console.error(`❌ ${item.name} failed: ${data.description || res.status}`);
    process.exit(1);
  }
  console.log(`📨 ${item.name} delivered to ${item.group} (${item.chatIdSource}), message_id=${data.result.message_id}`);
}

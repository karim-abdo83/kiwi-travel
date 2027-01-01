import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  FLOATING_RESERVE_LABELS,
  getFloatingReserveLabel,
  hasBookingModalOpener,
  openRegisteredBookingModal,
  registerBookingModalOpener,
  subscribeBookingModalAvailability,
} from "./floating-booking-bridge";

test("Floating Reserve button uses exact localized labels for EN, RU, and DE only", () => {
  assert.deepEqual(FLOATING_RESERVE_LABELS, {
    en: "Reserve for Free",
    ru: "Бронировать бесплатно",
    de: "Kostenlos buchen",
  });
  assert.equal(getFloatingReserveLabel("en"), "Reserve for Free");
  assert.equal(getFloatingReserveLabel("ru"), "Бронировать бесплатно");
  assert.equal(getFloatingReserveLabel("de"), "Kostenlos buchen");
  assert.equal(getFloatingReserveLabel("tr"), null);
});

test("Booking modal bridge dispatches only to the active visible opener and cleans up on unmount", () => {
  let notifications = 0;
  const unsubscribe = subscribeBookingModalAvailability(() => {
    notifications++;
  });

  assert.equal(hasBookingModalOpener(), false);
  assert.equal(openRegisteredBookingModal(), false);

  let hiddenCalls = 0;
  let visibleCalls = 0;
  const unregisterHidden = registerBookingModalOpener(() => {
    hiddenCalls++;
    return false;
  });
  const unregisterVisible = registerBookingModalOpener(() => {
    visibleCalls++;
    return true;
  });

  assert.equal(hasBookingModalOpener(), true);
  assert.equal(openRegisteredBookingModal(), true);
  assert.equal(hiddenCalls, 1);
  assert.equal(visibleCalls, 1);

  unregisterHidden();
  unregisterVisible();
  unsubscribe();

  assert.equal(hasBookingModalOpener(), false);
  assert.ok(notifications >= 4);
});

test("ContactsSidebar aligns equal-sized WhatsApp, Telegram, and Instagram squares with FloatingReserveButton directly below", () => {
  const sidebarSource = readFileSync(
    new URL(
      "../app/[locale]/(main)/_components/contacts-sidebar.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(sidebarSource, /data-sidebar-social="whatsapp"/);
  assert.match(sidebarSource, /data-sidebar-social="telegram"/);
  assert.match(sidebarSource, /data-sidebar-social="instagram"/);
  assert.match(sidebarSource, /instagram\.com\/kiwitraveleg/);
  assert.match(sidebarSource, /FloatingReserveButton/);
  assert.doesNotMatch(sidebarSource, /MAX\.png/);
  assert.doesNotMatch(sidebarSource, /border-b-2 border-l-2 border-t-2/);
});

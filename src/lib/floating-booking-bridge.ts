export const FLOATING_RESERVE_LABELS = {
  en: "Reserve for Free",
  ru: "Бронировать бесплатно",
  de: "Kostenlos buchen",
} as const;

export type FloatingReserveLocale = keyof typeof FLOATING_RESERVE_LABELS;

export function getFloatingReserveLabel(locale: string): string | null {
  if (locale in FLOATING_RESERVE_LABELS) {
    return FLOATING_RESERVE_LABELS[locale as FloatingReserveLocale];
  }
  return null;
}

type BookingModalOpener = () => boolean;

const openers = new Set<BookingModalOpener>();
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

export function registerBookingModalOpener(opener: BookingModalOpener) {
  openers.add(opener);
  notifyListeners();
  return () => {
    openers.delete(opener);
    notifyListeners();
  };
}

export function hasBookingModalOpener() {
  return openers.size > 0;
}

export function subscribeBookingModalAvailability(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function openRegisteredBookingModal() {
  for (const opener of openers) {
    if (opener()) return true;
  }
  return false;
}

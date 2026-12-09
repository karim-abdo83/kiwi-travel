import { searchDisplayName } from "./tour-search";

export type PickupOption = { destinationId: number; label: string; usdCents: number; eurCents: number };
export type PickupSnapshot = { destinationId: number; label: string; feeInCents: number; currency: "USD" | "EUR" };

export function pickupCurrency(locale: string): "USD" | "EUR" {
  return locale === "en" || locale === "de" ? "EUR" : "USD";
}

export function pickupFee(option: PickupOption, currency: "USD" | "EUR") {
  return currency === "EUR" ? option.eurCents : option.usdCents;
}

export function pickupLabels(locale: string) {
  return ({
    ru: { area: "Место трансфера", fee: "Доплата за трансфер", subtotal: "Стоимость экскурсии", free: "Бесплатно" },
    de: { area: "Abholgebiet", fee: "Abholzuschlag", subtotal: "Tourpreis", free: "Kostenlos" },
    tr: { area: "Alış bölgesi", fee: "Alış ek ücreti", subtotal: "Tur ücreti", free: "Ücretsiz" },
  } as Record<string, { area: string; fee: string; subtotal: string; free: string }>)[locale] ??
    { area: "Pickup area", fee: "Pickup fee", subtotal: "Tour subtotal", free: "Free" };
}


type PickupPlace = { id: number; nameEn: string; nameRu: string; nameTr: string; nameDe: string | null };
export function pickupOptions(primary: PickupPlace, areas: {
  destination: PickupPlace; usdCents: number; eurCents: number;
}[], locale: string): PickupOption[] {
  if (!areas.length) return [];
  return [{ destination: primary, usdCents: 0, eurCents: 0 }, ...areas].map(({ destination, usdCents, eurCents }) => ({
    destinationId: destination.id,
    label: searchDisplayName(locale, {
      en: destination.nameEn, ru: destination.nameRu, de: destination.nameDe, tr: destination.nameTr,
    }),
    usdCents, eurCents,
  }));
}

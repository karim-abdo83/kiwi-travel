export const privateToursEnabled =
  process.env.NEXT_PUBLIC_PRIVATE_TOURS_ENABLED === "true";

export function partyPrice(prices: number[], adults: number, children: number, infants: number) {
  return adults + children + infants <= prices.length
    ? prices[adults + children - 1]
    : undefined;
}

export function quoteLabel(locale: string) {
  return ({ ru: "Узнать цену", de: "Preis anfragen", tr: "Fiyat iste" } as Record<string, string>)[locale] ?? "Request a quote";
}

export function privateTourLabels(locale: string) {
  switch (locale) {
    case "ru":
      return { excursions: "Экскурсии", privateTours: "Индивидуальные и VIP-туры", viewAll: "Смотреть все", blog: "Блог", empty: "Нет доступных туров", book: "Забронировать", request: "Запросить бронирование" };
    case "de":
      return { excursions: "Ausflüge", privateTours: "Privat- & VIP-Touren", viewAll: "Alle ansehen", blog: "Blog", empty: "Keine Touren verfügbar", book: "Buchen", request: "Buchung anfragen" };
    case "tr":
      return { excursions: "Geziler", privateTours: "Özel ve VIP Turlar", viewAll: "Tümünü gör", blog: "Blog", empty: "Tur bulunamadı", book: "Rezervasyon yap", request: "Rezervasyon talep et" };
    default:
      return { excursions: "Excursions", privateTours: "Private & VIP Tours", viewAll: "View all", blog: "Blog", empty: "No tours available", book: "Book", request: "Request booking" };
  }
}

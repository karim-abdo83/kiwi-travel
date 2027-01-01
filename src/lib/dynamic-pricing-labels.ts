import type { DynamicAdvertisedPrice, PricingLocale } from "./dynamic-pricing";

const labels = {
  en: {
    person: "per person",
    group: "per group",
    unit: "per unit",
    supplement: "per traveler",
    quantity: "Quantity",
    travelers: "Travelers",
    seats: "Seats",
    program: "Program",
    choose: "Choose a program",
    total: "Total",
    subtotal: "Ticket subtotal",
    invalid: "Select tickets within the listed limits.",
    age: "Age",
    years: "years",
    guest: "Traveler",
    extras: "Add-ons",
    optionalExtras: "Optional extras",
    free: "Free",
    min: "Minimum",
    max: "Maximum",
    included: "Included",
    extra: "Each additional traveler",
    required: "{count} travelers required",
    atLeast: "Minimum {count} travelers",
    atMost: "Maximum {count} travelers",
    minQuantity: "Minimum {count} tickets",
    capacity: "Up to {count} travelers per unit",
    ageFrom: "Age {count}+",
    ageTo: "Age up to {count}",
    ageRange: "Ages {min}–{max}",
    incompatible: "These tickets cannot be booked together",
    extrasRemoved:
      "Removed {count} add-on assignments because the travelers are no longer eligible.",
    companion:
      "Add an eligible accompanying traveler with a seat for restricted tickets.",
    fullName: "Enter your full name",
    hotel: "Hotel name / Address",
    room: "Room number / Special requests",
    from: "From",
  },
  ru: {
    person: "за человека",
    group: "за группу",
    unit: "за единицу",
    supplement: "за участника",
    quantity: "Количество",
    travelers: "Участники",
    seats: "Места",
    program: "Программа",
    choose: "Выберите программу",
    total: "Итого",
    subtotal: "Стоимость билетов",
    invalid: "Выберите билеты с учётом указанных ограничений.",
    age: "Возраст",
    years: "лет",
    guest: "Участник",
    extras: "Дополнительные услуги",
    optionalExtras: "Дополнительные опции",
    free: "Бесплатно",
    min: "Минимум",
    max: "Максимум",
    included: "Включено",
    extra: "За каждого дополнительного участника",
    required: "Требуется участников: {count}",
    atLeast: "Минимум участников: {count}",
    atMost: "Максимум участников: {count}",
    minQuantity: "Минимум билетов: {count}",
    capacity: "До {count} участников на единицу",
    ageFrom: "Возраст от {count} лет",
    ageTo: "Возраст до {count} лет",
    ageRange: "Возраст {min}–{max} лет",
    incompatible: "Эти билеты нельзя забронировать вместе",
    extrasRemoved:
      "Удалено дополнительных услуг: {count}. Выбранные участники больше не подходят для этих услуг.",
    companion:
      "Для билетов с ограничениями добавьте сопровождающего участника с местом.",
    fullName: "Введите имя и фамилию",
    hotel: "Название / адрес отеля",
    room: "Номер комнаты / особые пожелания",
    from: "От",
  },
  de: {
    person: "pro Person",
    group: "pro Gruppe",
    unit: "pro Einheit",
    supplement: "pro Person",
    quantity: "Anzahl",
    travelers: "Teilnehmer",
    seats: "Plätze",
    program: "Programm",
    choose: "Programm wählen",
    total: "Gesamt",
    subtotal: "Zwischensumme",
    invalid: "Wählen Sie Tickets innerhalb der angegebenen Grenzen.",
    age: "Alter",
    years: "Jahre",
    guest: "Teilnehmer",
    extras: "Zusatzleistungen",
    optionalExtras: "Optionale Extras",
    free: "Kostenlos",
    min: "Mindestens",
    max: "Höchstens",
    included: "Inklusive",
    extra: "Je weitere Person",
    required: "{count} Teilnehmer erforderlich",
    atLeast: "Mindestens {count} Teilnehmer",
    atMost: "Höchstens {count} Teilnehmer",
    minQuantity: "Mindestens {count} Tickets",
    capacity: "Bis zu {count} Teilnehmer pro Einheit",
    ageFrom: "Ab {count} Jahren",
    ageTo: "Bis {count} Jahre",
    ageRange: "{min}–{max} Jahre",
    incompatible: "Diese Tickets können nicht zusammen gebucht werden",
    extrasRemoved:
      "{count} Zusatzleistungen wurden entfernt, da die Teilnehmer die Voraussetzungen nicht mehr erfüllen.",
    companion:
      "Buchen Sie für Tickets mit Einschränkungen eine berechtigte Begleitperson mit Sitzplatz.",
    fullName: "Geben Sie Ihren vollständigen Namen ein",
    hotel: "Hotelname / Adresse",
    room: "Zimmernummer / besondere Wünsche",
    from: "Ab",
  },
};

export function pricingLabels(locale: string) {
  return labels[locale as PricingLocale] ?? labels.en;
}

export function formatTicketAgeRange(
  minAge: number | undefined,
  maxAge: number | undefined,
  locale: string,
): string | null {
  if (minAge === undefined && maxAge === undefined) return null;
  if (locale === "ru") {
    if (minAge !== undefined && maxAge !== undefined) {
      return `${minAge}–${maxAge} лет`;
    }
    if (minAge !== undefined) return `от ${minAge} лет`;
    return `до ${maxAge} лет`;
  }
  if (locale === "de") {
    if (minAge !== undefined && maxAge !== undefined) {
      return `${minAge}–${maxAge} Jahre`;
    }
    if (minAge !== undefined) return `ab ${minAge} Jahren`;
    return `bis ${maxAge} Jahre`;
  }
  if (minAge !== undefined && maxAge !== undefined) {
    return `${minAge}–${maxAge} years`;
  }
  if (minAge !== undefined) return `${minAge}+ years`;
  return `up to ${maxAge} years`;
}

export function advertisedDetails(
  price: DynamicAdvertisedPrice,
  locale: string,
) {
  const t = pricingLabels(locale);
  return [
    t[price.method],
    price.participants > 1
      ? (price.exactParty ? t.required : t.atLeast).replace(
          "{count}",
          String(price.participants),
        )
      : null,
    price.exactParty || !price.maxParticipants
      ? null
      : t.atMost.replace("{count}", String(price.maxParticipants)),
    price.method === "unit" && price.quantity > 1
      ? t.minQuantity.replace("{count}", String(price.quantity))
      : null,
    price.capacity
      ? t.capacity.replace("{count}", String(price.capacity))
      : null,
    price.maxAge === undefined
      ? price.minAge === undefined
        ? null
        : t.ageFrom.replace("{count}", String(price.minAge))
      : price.minAge === undefined
        ? t.ageTo.replace("{count}", String(price.maxAge))
        : t.ageRange
            .replace("{min}", String(price.minAge))
            .replace("{max}", String(price.maxAge)),
  ]
    .filter(Boolean)
    .join(" · ");
}

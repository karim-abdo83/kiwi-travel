import { Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function formatDuration(duration: string, locale: string) {
  const match = /^(\d+(?:[.,]\d+)?)(?:\s*[-–]\s*(\d+(?:[.,]\d+)?))?\s*(days?|d|hours?|h|minutes?|mins?|m)$/i.exec(duration.trim());
  if (!match?.[1] || !match[3]) return null;

  const unit = match[3].toLowerCase();
  const formatter = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: unit.startsWith("d") ? "day" : unit.startsWith("h") ? "hour" : "minute",
    unitDisplay: "long",
  });
  const start = Number(match[1].replace(",", "."));
  if (!match[2]) return formatter.format(start);
  const parts = formatter.formatToParts(Number(match[2].replace(",", ".")));
  const firstDigit = parts.findIndex(({ type }) => type === "integer");
  const startLabel = new Intl.NumberFormat(locale).format(start);
  return parts.map(({ value }, index) => index === firstDigit ? `${startLabel}–${value}` : value).join("");
}

interface TripCardInfoProps {
  trip: {
    availableDays: readonly string[];
    duration: string;
    reviewsValue: number;
    reviewsCount: number;
  };
}

export function TripCardInfo({ trip }: TripCardInfoProps) {
  const locale = useLocale();
  const t = useTranslations("TourCard");
  const operatingDays = weekdays.filter((day) => trip.availableDays.includes(day));
  const weekdayFormat = new Intl.DateTimeFormat(locale, {
    weekday: operatingDays.length > 2 ? "short" : "long",
    timeZone: "UTC",
  });
  const schedule = operatingDays.length === weekdays.length
    ? t("everyDay")
    : operatingDays.map((day) => {
      const label = weekdayFormat.format(new Date(Date.UTC(2024, 0, 1 + weekdays.indexOf(day))));
      return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
    }).join(", ");
  const duration = formatDuration(trip.duration, locale);
  const rating = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(trip.reviewsValue);

  return (
    <div className="mt-2 space-y-2">
      {trip.reviewsCount > 0 && Number.isFinite(trip.reviewsValue) && (
        <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-sm">
          <Star className="size-4 shrink-0 fill-yellow-400 text-yellow-500" aria-hidden="true" />
          <span className="font-semibold">{rating}</span>
          <span className="text-muted-foreground">({t("reviewCount", { count: trip.reviewsCount })})</span>
        </p>
      )}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2 gap-y-1 text-xs leading-snug">
        <dt className="text-muted-foreground">{t("availableDays")}</dt>
        <dd className="text-right font-medium">{schedule || "—"}</dd>
        <dt className="text-muted-foreground">{t("duration")}</dt>
        <dd className="text-right font-medium">{duration ?? "—"}</dd>
      </dl>
    </div>
  );
}

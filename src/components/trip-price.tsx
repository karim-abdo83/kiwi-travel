import { formatPrice } from "@/lib/group-card-price";
import { cn } from "@/lib/utils";

interface TripPriceProps {
  salePrice: number;
  saleLabel?: string;
  originalLabel?: string;
  originalPrice?: number | null;
  currency: string;
  className?: string;
  align?: "start" | "end";
}


export function TripPrice({
  salePrice,
  saleLabel,
  originalPrice,
  originalLabel,
  currency,
  className,
  align = "start",
}: TripPriceProps) {
  const hasDiscount =
    originalPrice !== null &&
    originalPrice !== undefined &&
    originalPrice > salePrice;

  if (!hasDiscount) {
    return (
      <span className={cn("text-lg font-bold", className)}>
        {saleLabel ?? `${currency}${formatPrice(salePrice)}`}
      </span>
    );
  }

  const discountPercentage = Math.round(
    ((originalPrice - salePrice) / originalPrice) * 100,
  );

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1",
        align === "end" && "justify-end text-right",
        className,
      )}
    >
      <span className="text-sm text-gray-500 line-through">
        {originalLabel ?? `${currency}${formatPrice(originalPrice)}`}
      </span>
      <span className="text-lg font-bold text-orange-500">
        {saleLabel ?? `${currency}${formatPrice(salePrice)}`}
      </span>
      <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-700">
        -{discountPercentage}%
      </span>
    </div>
  );
}

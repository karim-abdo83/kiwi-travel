import React from "react";
import type { tripBooking } from "@/server/db/schema";

export function BookingTicketSummary({
  booking,
}: {
  booking: Pick<
    typeof tripBooking.$inferSelect,
    | "ticketPriceSnapshot"
    | "pickupSnapshot"
    | "totalPriceInCents"
    | "adultsCount"
    | "childrenCount"
    | "infantsCount"
  >;
}) {
  const tickets = booking.ticketPriceSnapshot;
  if (!tickets || !("version" in tickets))
    return (
      <>
        {booking.adultsCount}
        {booking.childrenCount !== 0 && ` + ${booking.childrenCount} children`}
        {booking.infantsCount !== 0 && ` + ${booking.infantsCount} infants`}
      </>
    );

  const total =
    booking.totalPriceInCents ??
    tickets.totalPriceInCents + (booking.pickupSnapshot?.feeInCents ?? 0);
  return (
    <div className="space-y-1">
      <div>
        {tickets.people} travelers · {tickets.seats} seats
      </div>
      <div className="font-medium">
        {(total / 100).toFixed(2)} {tickets.currency}
      </div>
      {tickets.items.map((item) => (
        <div key={item.id} className="text-sm">
          {item.quantity} × {item.labels.en || item.label}
          {item.guests && ` · Travelers ${item.guests.join(", ")}`}
          {` · ${(item.subtotalInCents / 100).toFixed(2)} ${tickets.currency}`}
        </div>
      ))}
    </div>
  );
}

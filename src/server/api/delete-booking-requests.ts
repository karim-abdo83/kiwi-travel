import type { db } from "@/server/db";
import { tripBooking } from "@/server/db/schema";
import { TRPCError } from "@trpc/server";
import { and, inArray, sql } from "drizzle-orm";

function cairoDate() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)!.value).join("-");
}

export const bookingCanBeDeleted = () => sql<boolean>`(
  ${tripBooking.bookingDate} < ${cairoDate()}::date
  AND NOT EXISTS (SELECT 1 FROM reviews WHERE reviews.trip_booking_id = ${tripBooking.id})
  AND NOT EXISTS (SELECT 1 FROM confirm_notifications WHERE confirm_notifications.trip_booking_id = ${tripBooking.id})
  AND NOT EXISTS (SELECT 1 FROM review_notifications WHERE review_notifications.trip_booking_id = ${tripBooking.id})
)`;

export function deleteBookingRequests(database: Pick<typeof db, "transaction">, ids: number[]) {
  return database.transaction(async (tx) => {
    const selected = inArray(tripBooking.id, ids);
    // Parent row locks prevent new foreign-key dependencies during the eligibility check.
    await tx.select({ id: tripBooking.id }).from(tripBooking)
      .where(selected).orderBy(tripBooking.id).for("update");

    const deleted = await tx.delete(tripBooking)
      .where(and(selected, bookingCanBeDeleted())).returning({ id: tripBooking.id });

    if (deleted.length !== ids.length) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "At least one selected booking is protected or no longer exists. No bookings were deleted.",
      });
    }

    return { message: `Deleted ${deleted.length} booking request(s).` };
  }, { isolationLevel: "read committed" });
}

import { bookingCanBeDeleted, deleteBookingRequests } from "@/server/api/delete-booking-requests";
import { pickupOptions, pickupLabels } from "@/lib/pickup-pricing";
import { privateToursEnabled } from "@/lib/private-tours";
import { resolveBookingPricing } from "@/server/api/booking-pricing";
import {
  buildBookingDoneTelegramMessage,
  buildBookingTelegramMessage,
  dispatchBookingTelegramNotification,
  resolveAuthoritativeBookingLocale,
  resolveStoredBookingLocale,
} from "@/server/api/booking-telegram";
import { mainImage } from "@/lib/utils";
import {
  confirmNotification,
  reviewNotification,
  tripBooking,
  trip as tripTable,
} from "@/server/db/schema";
import { tripBookingFormSchema } from "@/validators/trip-booking-schema";
import { TRPCError } from "@trpc/server";
import { and, count, desc, eq, inArray, ne } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import nodemailer from "nodemailer";
import path from "path";
import {
  adminProcedure,
  authProtectedProcedure,
  createTRPCRouter,
  publicProcedure,
} from "../trpc";
import { env } from "@/env";
import { render } from "@react-email/components";
import { BookingEmail } from "../email/booking-email";
import { currentUser } from "@clerk/nextjs/server";
import { attributionColumns } from "@/server/analytics/attribution";

const emailTransporter = nodemailer.createTransport({
  host: env.EMAIL_SENDING_HOST,
  port: Number(env.EMAIL_SENDING_PORT),
  secure: true,
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
  auth: {
    user: env.EMAIL_SENDING_ADDRESS,
    pass: env.EMAIL_SENDING_PASSWORD,
  },
});

function telegramConfigFromEnv() {
  return {
    botToken: env.TELEGRAM_BOT_TOKEN,
    ruChatId: env.TELEGRAM_RU_CHAT_ID,
    legacyAdminChatId: env.TELEGRAM_ADMIN_CHAT_ID,
    internationalChatId: env.TELEGRAM_INTERNATIONAL_CHAT_ID,
    legacyEnglishChatId: env.TELEGRAM_ENGLISH_BOOKINGS_CHAT_ID,
  };
}

function areBookingNotificationsDisabled() {
  return (
    process.env.KIWI_DISABLE_BOOKING_NOTIFICATIONS === "true" ||
    process.env.KIWI_PREVIEW === "true" ||
    process.env.VERCEL_ENV === "preview"
  );
}

const voucherColumns = {
  totalPriceInCents: true, ticketPriceSnapshot: true, bookingDate: true, userPhone: true,
} as const;

function dynamicVoucher(booking?: Pick<typeof tripBooking.$inferSelect,
  "totalPriceInCents" | "ticketPriceSnapshot" | "bookingDate" | "userPhone" | "userName" | "userEmail" | "pickupSnapshot"> &
  { titleEn: string; titleRu: string; titleDe: string | null }) {
  const tickets = booking?.ticketPriceSnapshot;
  if (!booking || !tickets || !("version" in tickets)) return undefined;
  const tripTitle = (tickets.locale === "ru" ? booking.titleRu : tickets.locale === "de" ? booking.titleDe : booking.titleEn) || booking.titleEn;
  return {
    fullName: booking.userName ?? "", email: booking.userEmail ?? "", phoneNumber: booking.userPhone,
    bookingDate: booking.bookingDate, tripTitle, numberOfPeople: tickets.people,
    adultsCount: tickets.people, childrenCount: 0, infantsCount: 0,
    tickets, currency: tickets.currency, pickupLabels: pickupLabels(tickets.locale),
    totalAmount: (booking.totalPriceInCents ?? tickets.totalPriceInCents + (booking.pickupSnapshot?.feeInCents ?? 0)) / 100,
  };
}

export const tripBookingRouter = createTRPCRouter({
  list: authProtectedProcedure.query(
    async ({ ctx }) =>
      await ctx.db.query.tripBooking
        .findMany({
          where: ({ userId }, { eq }) => eq(userId, ctx.userId),
          with: {
            review: {
              columns: {
                ratingValue: true,
              },
            },
            trip: {
              columns: {
                id: true,
                titleEn: true,
                titleRu: true,
                assetsUrls: true,
                adultTripPriceInCents: true,
              },
              with: {
                destination: {
                  columns: {
                    id: true,
                    nameEn: true,
                    nameRu: true,
                  },
                  with: {
                    country: true,
                  },
                },
              },
            },
          },
        })
        .then((res) =>
          res.map((item) => ({
            id: item.id,
            status: item.status,
            bookingDate: item.bookingDate,
            travelersCount:
              item.adultsCount + item.childrenCount + item.infantsCount,
            review: item.review,
            titleEn: item.trip.titleEn,
            titleRu: item.trip.titleRu,
            image: mainImage(item.trip.assetsUrls),
            locationEn: `${item.trip.destination.country.nameEn}, ${item.trip.destination.nameEn}`,
            locationRu: `${item.trip.destination.country.nameRu}, ${item.trip.destination.nameRu}`,
            price: Math.floor(item.trip.adultTripPriceInCents / 100),
            ticketTotal: item.pickupSnapshot && item.totalPriceInCents !== null ? {
              cents: item.totalPriceInCents, currency: item.pickupSnapshot.currency,
            } : item.ticketPriceSnapshot ? {
              cents: item.ticketPriceSnapshot.totalPriceInCents,
              currency: item.ticketPriceSnapshot.currency,
            } : null,
          })),
        ),
  ),
  view: authProtectedProcedure.input(z.number()).query(
    async ({ ctx, input }) =>
      await ctx.db.query.tripBooking.findFirst({
        where: ({ id, userId }, { eq, and }) =>
          and(eq(userId, ctx.userId), eq(id, input)),
        with: {
          review: {
            columns: {
              id: true,
              message: true,
              ratingValue: true,
              createdAt: true,
            },
          },
          trip: {
            columns: {
              id: true,
              slug: true,
              titleEn: true,
              titleRu: true,
              assetsUrls: true,
              adultTripPriceInCents: true,
              childTripPriceInCents: true,
              isConfirmationRequired: true,
            },
            with: {
              destination: {
                columns: {
                  id: true,
                  nameEn: true,
                  nameRu: true,
                },
                with: {
                  country: true,
                },
              },
            },
          },
        },
      }),
  ),
  create: authProtectedProcedure
    .input(
      tripBookingFormSchema.extend({
        tripId: z.number({ required_error: "Trip is required" }),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const bookingLocale = resolveAuthoritativeBookingLocale({
        bookingLocale: input.bookingLocale,
        pricingLocale: input.pricingLocale,
        referer: ctx.headers.get("referer"),
        attribution: input.attribution,
      });
      const translationLocale = bookingLocale ?? (await getLocale());
      const t = await getTranslations({
        locale: translationLocale,
        namespace: "TripDetailsPage.bookingForm",
      });

      const trip = await ctx.db.query.trip.findFirst({
        columns: {
          id: true,
          slug: true,
          titleRu: true,
          titleEn: true,
          titleDe: true,
          adultTripPriceInCents: true,
          childTripPriceInCents: true,
          isConfirmationRequired: true,
          partyPricesInCents: true,
          englishAdultTripPriceInCents: true,
          serviceFormat: true,
          isVip: true,
          manualQuote: true,
          ticketPricing: true,
          pricingSystem: true,
          dynamicPricing: true,
          pricingRevision: true,
          updatedAt: true,
          isAvailable: true,
        },
        with: {
          destination: true,
          pickupAreas: { with: { destination: true } },
        },
        where: ({ id }, { eq }) => eq(id, input.tripId),
      });

      if (!trip) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Trip doesn't exist with provided `tripId`",
        });
      }

      const pricingLocale =
        input.bookingLocale ?? input.pricingLocale ?? translationLocale;
      const options = privateToursEnabled && (trip.serviceFormat === "private" || trip.isVip)
        ? pickupOptions(trip.destination, trip.pickupAreas, pricingLocale) : [];
      const { totalPriceInCents, pickupSnapshot, bookingCurrency, adultUnitPrice, childUnitPrice, ticketPriceSnapshot, ticketPeople, dynamicSnapshot } =
        resolveBookingPricing(trip, input, pricingLocale, options);

      const user = (await currentUser())!;

      const createdBooking = await ctx.db.transaction(async (tx) => {
        const [current] = await tx.select({
          pricingSystem: tripTable.pricingSystem, updatedAt: tripTable.updatedAt, pricingRevision: tripTable.pricingRevision,
        }).from(tripTable).where(eq(tripTable.id, trip.id)).for("share");
        if (!current || current.pricingSystem !== trip.pricingSystem ||
            (trip.pricingSystem === "dynamic_v2" && (current.pricingRevision !== trip.pricingRevision ||
              current.updatedAt?.getTime() !== trip.updatedAt?.getTime()))) {
          throw new TRPCError({ code: "CONFLICT", message: "Trip pricing changed. Refresh and check the new total." });
        }
        const [booking] = await tx.insert(tripBooking)
        .values({
          userId: ctx.userId,
          userName:
            input.name ||
            (user.firstName && user.lastName
              ? `${user.firstName} ${user.lastName}`
              : user.firstName || null),
          userPhone: input.phone,
          userEmail: user.emailAddresses[0]!.emailAddress,
          totalPriceInCents,
          pickupSnapshot,
          ticketPriceSnapshot,
          adultPriceInCents: adultUnitPrice,
          childPriceInCents: childUnitPrice,
          adultsCount: ticketPeople ?? input.adultsCount,
          childrenCount: ticketPeople === undefined ? input.childrenCount : 0,
          infantsCount: ticketPeople === undefined ? input.infantsCount : 0,
          tripId: input.tripId,
          bookingDate: input.date,
          status: trip.isConfirmationRequired ? "pending" : "accepted",
          ...attributionColumns(input.attribution),
        })
        .returning({ id: tripBooking.id });
        return booking!;
      });

      const bookingLink = `${env.NEXT_PUBLIC_APP_URL}/dashboard/bookings`;

      await dispatchBookingTelegramNotification({
        locale: bookingLocale,
        message: bookingLocale
          ? buildBookingTelegramMessage({
              locale: bookingLocale,
              bookingId: createdBooking!.id,
              tripId: input.tripId,
              tripSlug: trip.slug,
              tripTitleRu: trip.titleRu,
              tripTitleEn: trip.titleEn,
              tripTitleDe: trip.titleDe,
              customerName: input.name || user.firstName || "Guest",
              customerEmail: user.emailAddresses[0]?.emailAddress || "",
              customerPhone: input.phone,
              hotelNameAddress: input.hotelNameAddress,
              roomNumberOrSpecialRequests: input.roomNumberOrSpecialRequests,
              bookingDate: input.date,
              adultsCount: ticketPeople ?? input.adultsCount,
              childrenCount: ticketPeople === undefined ? input.childrenCount : 0,
              infantsCount: ticketPeople === undefined ? input.infantsCount : 0,
              totalPriceInCents,
              currency: bookingCurrency,
              pickupSnapshot,
              tickets: dynamicSnapshot,
              appUrl: env.NEXT_PUBLIC_APP_URL,
            })
          : "",
        config: telegramConfigFromEnv(),
        notificationsDisabled: areBookingNotificationsDisabled(),
      });

      const tEmail = await getTranslations({
        locale: translationLocale,
        namespace: "General.bookingEmail.new",
      });
      // Calculate totals for email
      const totalPeople =
        ticketPeople ?? input.adultsCount + input.childrenCount + input.infantsCount;
      const emailTotal = totalPriceInCents / 100;
      const emailTripTitle =
        translationLocale === "ru"
          ? trip.titleRu || trip.titleEn
          : translationLocale === "de"
            ? trip.titleDe || trip.titleEn
            : trip.titleEn;

      const emailHtml = await render(
        <BookingEmail
          bookingId={createdBooking!.id}
          bookingLink={bookingLink}
          translations={tEmail}
          bookingData={{
            fullName:
              input.name ||
              (user.firstName && user.lastName
                ? `${user.firstName} ${user.lastName}`
                : user.firstName || "Guest User"),
            email: user.emailAddresses[0]!.emailAddress,
            phoneNumber: input.phone,
            bookingDate: input.date,
            numberOfPeople: totalPeople,
            childrenCount: input.childrenCount,
            adultsCount: input.adultsCount,
            infantsCount: input.infantsCount,
            totalAmount: emailTotal,
            currency: bookingCurrency,
            pickup: pickupSnapshot,
            tickets: dynamicSnapshot,
            pickupLabels: pickupLabels(translationLocale),
            tripTitle: emailTripTitle,
            hotelNameAddress: input.hotelNameAddress,
            roomNumberOrSpecialRequests: input.roomNumberOrSpecialRequests,
            additionalNotes: "",
          }}
        />,
      );

      await sendEmail({
        email: emailHtml,
        to: user.emailAddresses[0]!.emailAddress,
        subject: tEmail("title"), // например, "📩 Новая бронь"
      });

      return {
        bookingId: createdBooking!.id,
        bookingValue: emailTotal,
        currency: bookingCurrency,
        productId: input.tripId,
        message: trip.isConfirmationRequired
          ? t("successMessageWithConfirm")
          : t("successMessage"),
      };
    }),
  createAnonymously: publicProcedure
    .input(
      tripBookingFormSchema.extend({
        tripId: z.number({ required_error: "Trip is required" }),
        email: z.string().email({ message: "Email is required" }),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const bookingLocale = resolveAuthoritativeBookingLocale({
        bookingLocale: input.bookingLocale,
        pricingLocale: input.pricingLocale,
        referer: ctx.headers.get("referer"),
        attribution: input.attribution,
      });
      const translationLocale = bookingLocale ?? (await getLocale());
      const t = await getTranslations({
        locale: translationLocale,
        namespace: "TripDetailsPage.bookingForm",
      });

      const trip = await ctx.db.query.trip.findFirst({
        columns: {
          id: true,
          slug: true,
          titleRu: true,
          titleEn: true,
          titleDe: true,
          adultTripPriceInCents: true,
          childTripPriceInCents: true,
          isConfirmationRequired: true,
          partyPricesInCents: true,
          englishAdultTripPriceInCents: true,
          serviceFormat: true,
          isVip: true,
          manualQuote: true,
          ticketPricing: true,
          pricingSystem: true,
          dynamicPricing: true,
          pricingRevision: true,
          updatedAt: true,
          isAvailable: true,
        },
        with: {
          destination: true,
          pickupAreas: { with: { destination: true } },
        },
        where: ({ id }, { eq }) => eq(id, input.tripId),
      });

      if (!trip) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Trip doesn't exist with provided `tripId`",
        });
      }

      const pricingLocale =
        input.bookingLocale ?? input.pricingLocale ?? translationLocale;
      const options = privateToursEnabled && (trip.serviceFormat === "private" || trip.isVip)
        ? pickupOptions(trip.destination, trip.pickupAreas, pricingLocale) : [];
      const { totalPriceInCents, pickupSnapshot, bookingCurrency, adultUnitPrice, childUnitPrice, ticketPriceSnapshot, ticketPeople, dynamicSnapshot } =
        resolveBookingPricing(trip, input, pricingLocale, options);

      const existingBooking = await ctx.db.query.tripBooking.findFirst({
        columns: {
          id: true,
        },
        where: ({ userId, tripId, status, bookingDate }, { eq, and }) =>
          and(
            eq(userId, input.email),
            eq(tripId, input.tripId),
            eq(bookingDate, input.date),
            inArray(status, ["pending", "accepted"]),
          ),
      });

      if (existingBooking) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: t("existingBookingError"),
        });
      }

      const createdBooking = await ctx.db.transaction(async (tx) => {
        const [current] = await tx.select({
          pricingSystem: tripTable.pricingSystem, updatedAt: tripTable.updatedAt, pricingRevision: tripTable.pricingRevision,
        }).from(tripTable).where(eq(tripTable.id, trip.id)).for("share");
        if (!current || current.pricingSystem !== trip.pricingSystem ||
            (trip.pricingSystem === "dynamic_v2" && (current.pricingRevision !== trip.pricingRevision ||
              current.updatedAt?.getTime() !== trip.updatedAt?.getTime()))) {
          throw new TRPCError({ code: "CONFLICT", message: "Trip pricing changed. Refresh and check the new total." });
        }
        const [booking] = await tx.insert(tripBooking)
        .values({
          userId: input.email,
          userName: input.name || null,
          userPhone: input.phone,
          userEmail: input.email,
          totalPriceInCents,
          pickupSnapshot,
          ticketPriceSnapshot,
          adultPriceInCents: adultUnitPrice,
          childPriceInCents: childUnitPrice,
          adultsCount: ticketPeople ?? input.adultsCount,
          childrenCount: ticketPeople === undefined ? input.childrenCount : 0,
          infantsCount: ticketPeople === undefined ? input.infantsCount : 0,
          tripId: input.tripId,
          bookingDate: input.date,
          status: trip.isConfirmationRequired ? "pending" : "accepted",
          ...attributionColumns(input.attribution),
        })
        .returning({ id: tripBooking.id });
        return booking!;
      });

      const bookingLink = `${env.NEXT_PUBLIC_APP_URL}/dashboard/bookings`;

      await dispatchBookingTelegramNotification({
        locale: bookingLocale,
        message: bookingLocale
          ? buildBookingTelegramMessage({
              locale: bookingLocale,
              bookingId: createdBooking!.id,
              tripId: input.tripId,
              tripSlug: trip.slug,
              tripTitleRu: trip.titleRu,
              tripTitleEn: trip.titleEn,
              tripTitleDe: trip.titleDe,
              customerName: input.name || "Guest",
              customerEmail: input.email || "",
              customerPhone: input.phone,
              hotelNameAddress: input.hotelNameAddress,
              roomNumberOrSpecialRequests: input.roomNumberOrSpecialRequests,
              bookingDate: input.date,
              adultsCount: ticketPeople ?? input.adultsCount,
              childrenCount: ticketPeople === undefined ? input.childrenCount : 0,
              infantsCount: ticketPeople === undefined ? input.infantsCount : 0,
              totalPriceInCents,
              currency: bookingCurrency,
              pickupSnapshot,
              tickets: dynamicSnapshot,
              appUrl: env.NEXT_PUBLIC_APP_URL,
            })
          : "",
        config: telegramConfigFromEnv(),
        notificationsDisabled: areBookingNotificationsDisabled(),
      });

      const tEmail = await getTranslations({
        locale: translationLocale,
        namespace: "General.bookingEmail.new",
      });

      // Calculate totals for email
      const totalPeople =
        ticketPeople ?? input.adultsCount + input.childrenCount + input.infantsCount;
      const emailTotal = totalPriceInCents / 100;
      const emailTripTitle =
        translationLocale === "ru"
          ? trip.titleRu || trip.titleEn
          : translationLocale === "de"
            ? trip.titleDe || trip.titleEn
            : trip.titleEn;

      const emailHtml = await render(
        <BookingEmail
          bookingId={createdBooking!.id}
          bookingLink={bookingLink}
          translations={tEmail}
          bookingData={{
            fullName: input.name || "Guest User",
            email: input.email,
            phoneNumber: input.phone,
            bookingDate: input.date,
            numberOfPeople: totalPeople,
            childrenCount: input.childrenCount,
            adultsCount: input.adultsCount,
            infantsCount: input.infantsCount,
            totalAmount: emailTotal,
            currency: bookingCurrency,
            pickup: pickupSnapshot,
            tickets: dynamicSnapshot,
            pickupLabels: pickupLabels(translationLocale),
            tripTitle: emailTripTitle,
            hotelNameAddress: input.hotelNameAddress,
            roomNumberOrSpecialRequests: input.roomNumberOrSpecialRequests,
            additionalNotes: "",
          }}
        />,
      );

      await sendEmail({
        email: emailHtml,
        to: input.email,
        subject: tEmail("title"), // например, "📩 Нова бронь"
      });

      return {
        bookingId: createdBooking!.id,
        bookingValue: emailTotal,
        currency: bookingCurrency,
        productId: input.tripId,
        message: trip.isConfirmationRequired
          ? t("successMessageWithConfirm")
          : t("successMessage"),
      };
    }),
  cancel: authProtectedProcedure
    .input(z.number())
    .mutation(async ({ ctx, input }) => {
      const booking = await ctx.db.query.tripBooking.findFirst({
        where: ({ id, userId }, { eq, and }) =>
          and(eq(userId, ctx.userId), eq(id, input)),
        columns: {
          status: true,
        },
        with: {
          trip: {
            columns: {
              isConfirmationRequired: true,
            },
          },
        },
      });

      if (!booking)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "no booking with provided id by current user",
        });

      if (booking.status !== "accepted" && booking.status !== "pending")
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "you can only cancel requests that is in 'pending' or 'accepted' statuses",
        });

      if (booking.status === "accepted" && booking.trip.isConfirmationRequired)
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "you can't cancel accepted booking that need admin confirmation, contact the admin firstly",
        });

      await ctx.db
        .update(tripBooking)
        .set({
          status: "cancelled",
        })
        .where(eq(tripBooking.id, input));

      const t = await getTranslations("ToastMessages");

      return {
        message: t("CancelBooking"),
      };
    }),
  adminListByDate: adminProcedure
    .input(
      z.object({
        tripId: z.number(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      }),
    )
    .query(
      async ({ ctx, input }) =>
        await ctx.db.query.tripBooking.findMany({
          where: ({ tripId, bookingDate }, { and, eq }) =>
            and(eq(tripId, input.tripId), eq(bookingDate, input.date)),
        }),
    ),
  adminConfirmBooking: adminProcedure
    .input(z.number())
    .mutation(async ({ ctx, input }) => {
      const notificationBooking = await ctx.db.transaction(async (tx) => {
        const [changed] = await tx
          .update(tripBooking)
          .set({
            status: "accepted",
          })
          .where(and(eq(tripBooking.id, input), ne(tripBooking.status, "accepted")))
          .returning({ id: tripBooking.id });
        if (!changed) return;

        const booking = await tx.query.tripBooking.findFirst({
          where: ({ id }, { eq }) => eq(id, input),
          columns: {
            id: true,
            tripId: true,
            userId: true,
            userEmail: true,
            userName: true,
            pickupSnapshot: true,
            ...voucherColumns,
          },
        });

        if (!booking) return;

        const trip = await tx.query.trip.findFirst({
          where: ({ id }, { eq }) => eq(id, booking.tripId),
          columns: {
            titleEn: true,
            titleRu: true,
            titleDe: true,
          },
        });

        if (!trip) return;

        await tx.insert(confirmNotification).values({
          userId: booking.userId,
          tripBookingId: booking.id,
          tripTitleEn: trip.titleEn,
          tripTitleRu: trip.titleRu,
          isCancelled: false,
        });

        return { ...booking, ...trip };
      });

      if (!notificationBooking) return { message: "No booking status change was needed." };
      const voucher = dynamicVoucher(notificationBooking);
      const t = await getTranslations({
        locale: voucher?.tickets.locale ?? await getLocale(),
        namespace: "General.bookingEmail.accepted",
      });

      const email = await render(
        <BookingEmail
          bookingId={input}
          bookingLink={`${env.NEXT_PUBLIC_APP_URL}/bookings/${input}`}
          translations={t}
          bookingData={{
            fullName: "",
            email: "",
            phoneNumber: "",
            bookingDate: "",
            numberOfPeople: 0,
            totalAmount: 0,
            pickup: notificationBooking?.pickupSnapshot,
            pickupLabels: pickupLabels(await getLocale()),
            tripTitle: "",
            hotelNameAddress: "",
            roomNumberOrSpecialRequests: "",
            additionalNotes: "",
            adultsCount: 0,
            childrenCount: 0,
            infantsCount: 0,
            ...voucher,
          }}
        />,
      );

      await sendEmail({
        email,
        to: notificationBooking?.userEmail ?? "",
        subject: t("title"),
      });

      return {
        message: "booking has been confirmed successfully",
      };
    }),
  adminCancelBooking: adminProcedure
    .input(z.number())
    .mutation(async ({ ctx, input }) => {
      const notificationBooking = await ctx.db.transaction(async (tx) => {
        const booking = await tx.query.tripBooking.findFirst({
          where: ({ id }, { eq }) => eq(id, input),
          columns: {
            id: true,
            tripId: true,
            userId: true,
            userEmail: true,
            userName: true,
            pickupSnapshot: true,
            ...voucherColumns,
          },
        });

        if (!booking) return;

        const trip = await tx.query.trip.findFirst({
          where: ({ id }, { eq }) => eq(id, booking.tripId),
          columns: {
            titleEn: true,
            titleRu: true,
            titleDe: true,
            isConfirmationRequired: true,
          },
        });

        if (!trip) return;

        if (!trip.isConfirmationRequired)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "you can only cancel bookings for confirm required trips",
          });

        const [changed] = await tx
          .update(tripBooking)
          .set({
            status: "cancelled",
          })
          .where(and(eq(tripBooking.id, input), ne(tripBooking.status, "cancelled")))
          .returning({ id: tripBooking.id });
        if (!changed) return;

        await tx.insert(confirmNotification).values({
          userId: booking.userId,
          tripBookingId: booking.id,
          tripTitleEn: trip.titleEn,
          tripTitleRu: trip.titleRu,
          isCancelled: true,
        });

        return { ...booking, ...trip };
      });

      if (!notificationBooking) return { message: "No booking status change was needed." };
      const voucher = dynamicVoucher(notificationBooking);
      const t = await getTranslations({
        locale: voucher?.tickets.locale ?? await getLocale(),
        namespace: "General.bookingEmail.rejected",
      });

      const email = await render(
        <BookingEmail
          bookingId={input}
          bookingLink={`${env.NEXT_PUBLIC_APP_URL}/bookings/${input}`}
          translations={t}
          bookingData={{
            fullName: "",
            email: "",
            phoneNumber: "",
            bookingDate: "",
            numberOfPeople: 0,
            totalAmount: 0,
            pickup: notificationBooking?.pickupSnapshot,
            pickupLabels: pickupLabels(await getLocale()),
            tripTitle: "",
            additionalNotes: "",
            adultsCount: 0,
            childrenCount: 0,
            infantsCount: 0,
            ...voucher,
          }}
        />,
      );

      await sendEmail({
        email,
        to: notificationBooking?.userEmail ?? "",
        subject: t("title"),
      });

      return {
        message: "booking has been cancelled successfully",
      };
    }),
  adminMarkAsDoneBooking: adminProcedure
    .input(z.number())
    .mutation(async ({ ctx, input }) => {
      const notificationBooking = await ctx.db.transaction(async (tx) => {
        const [changed] = await tx
          .update(tripBooking)
          .set({
            status: "done",
          })
          .where(and(eq(tripBooking.id, input), ne(tripBooking.status, "done")))
          .returning({ id: tripBooking.id });
        if (!changed) return;

        const booking = await tx.query.tripBooking.findFirst({
          where: ({ id }, { eq }) => eq(id, input),
          columns: {
            id: true,
            tripId: true,
            userId: true,
            userEmail: true,
            userName: true,
            pickupSnapshot: true,
            ...voucherColumns,
            lastLandingPage: true,
            currentLandingPage: true,
            firstLandingPage: true,
            originalLandingPage: true,
          },
        });

        if (!booking) return;

        const trip = await tx.query.trip.findFirst({
          where: ({ id }, { eq }) => eq(id, booking.tripId),
          columns: {
            titleEn: true,
            titleRu: true,
            titleDe: true,
          },
        });

        if (!trip) return;

        await tx.insert(reviewNotification).values({
          userId: booking.userId,
          tripBookingId: booking.id,
          tripTitleEn: trip.titleEn,
          tripTitleRu: trip.titleRu,
        });

        return { ...booking, ...trip };
      });

      if (!notificationBooking) return { message: "No booking status change was needed." };
      const voucher = dynamicVoucher(notificationBooking);
      const t = await getTranslations({
        locale: voucher?.tickets.locale ?? await getLocale(),
        namespace: "General.bookingEmail.completed",
      });

      const email = await render(
        <BookingEmail
          bookingId={input}
          bookingLink={`${env.NEXT_PUBLIC_APP_URL}/bookings/${input}`}
          translations={t}
          bookingData={{
            fullName: "",
            email: "",
            phoneNumber: "",
            bookingDate: "",
            numberOfPeople: 0,
            totalAmount: 0,
            pickup: notificationBooking?.pickupSnapshot,
            pickupLabels: pickupLabels(await getLocale()),
            tripTitle: "",
            additionalNotes: "",
            adultsCount: 0,
            childrenCount: 0,
            infantsCount: 0,
            ...voucher,
          }}
        />,
      );

      await sendEmail({
        email,
        to: notificationBooking?.userEmail ?? "",
        subject: t("title"),
      });

      const doneBookingLocale = resolveStoredBookingLocale(notificationBooking);
      await dispatchBookingTelegramNotification({
        locale: doneBookingLocale,
        message: doneBookingLocale
          ? buildBookingDoneTelegramMessage({
              bookingId: input,
              locale: doneBookingLocale,
              appUrl: env.NEXT_PUBLIC_APP_URL,
            })
          : "",
        config: telegramConfigFromEnv(),
        notificationsDisabled: areBookingNotificationsDisabled(),
      });

      return {
        message: "booking has been marked as done successfully",
      };
    }),
  adminUnseenBookingsCount: adminProcedure.query(
    async ({ ctx }) =>
      await ctx.db
        .select({
          count: count(),
        })
        .from(tripBooking)
        .where(eq(tripBooking.isSeenByAdmin, false)),
  ),
  adminList: adminProcedure.query(
    async ({ ctx }) =>
      await ctx.db.transaction(async (tx) => {
        const result = await tx.query.tripBooking.findMany({
          with: {
            trip: {
              columns: {
                titleEn: true,
              },
            },
          },
          orderBy: desc(tripBooking.isSeenByAdmin),
          extras: { canDelete: bookingCanBeDeleted().as("can_delete") },
        });

        await tx.update(tripBooking).set({
          isSeenByAdmin: true,
        });

        return result;
      }),
  ),
  adminDelete: adminProcedure
    .input(z.number().int().positive())
    .mutation(({ ctx, input }) => deleteBookingRequests(ctx.db, [input])),
  adminDeleteSelected: adminProcedure
    .input(z.array(z.number().int().positive()).min(1).max(1000)
      .refine((ids) => new Set(ids).size === ids.length, "Booking IDs must be unique."))
    .mutation(({ ctx, input }) => deleteBookingRequests(ctx.db, input)),
});

async function sendEmail({
  email,
  to,
  subject,
  copyToAdmin = true,
}: {
  email: string;
  to: string;
  subject: string;
  copyToAdmin?: boolean;
}): Promise<void> {
  if (areBookingNotificationsDisabled()) return;
  const publicDir = path.join(process.cwd(), "public");
  const emailLogoPath = path.join(publicDir, "email-logo.png");
  const attachments = [
    {
      filename: "email-logo.png",
      path: emailLogoPath,
      cid: "logo",
      contentType: "image/png",
    },
  ];

  try {
    await emailTransporter.sendMail({
      from: env.EMAIL_SENDING_ADDRESS,
      to,
      subject,
      html: email,
      attachments,
    });
    console.log(`✅ Email sent to ${to}`);
  } catch (err) {
    console.error("❌ Error sending email to user", err);
  }

  if (copyToAdmin && env.EMAIL_ADMIN_ADDRESS && env.EMAIL_ADMIN_ADDRESS.toLowerCase() !== to.toLowerCase()) {
    try {
      await emailTransporter.sendMail({
        from: env.EMAIL_SENDING_ADDRESS,
        to: env.EMAIL_ADMIN_ADDRESS,
        subject: `[ADMIN COPY] ${subject}`,
        html: email,
        attachments,
      });
      console.log(`📬 Admin copy sent to ${env.EMAIL_ADMIN_ADDRESS}`);
    } catch (err) {
      console.error("⚠️ Error sending admin copy", err);
    }
  }
}

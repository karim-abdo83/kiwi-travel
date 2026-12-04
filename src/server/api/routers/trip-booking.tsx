import { partyPrice, privateToursEnabled } from "@/lib/private-tours";
import { quoteTickets, ticketPlanForLocale } from "@/lib/ticket-pricing";
import { mainImage } from "@/lib/utils";
import {
  confirmNotification,
  reviewNotification,
  tripBooking,
} from "@/server/db/schema";
import { tripBookingFormSchema } from "@/validators/trip-booking-schema";
import { TRPCError } from "@trpc/server";
import { count, desc, eq, inArray } from "drizzle-orm";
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
  auth: {
    user: env.EMAIL_SENDING_ADDRESS,
    pass: env.EMAIL_SENDING_PASSWORD,
  },
});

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
            ticketTotal: item.ticketPriceSnapshot ? {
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
      const t = await getTranslations("TripDetailsPage.bookingForm");
      const locale = await getLocale();

      const trip = await ctx.db.query.trip.findFirst({
        columns: {
          id: true,
          slug: true,
          titleRu: true,
          titleEn: true,
          adultTripPriceInCents: true,
          childTripPriceInCents: true,
          isConfirmationRequired: true,
          partyPricesInCents: true,
          manualQuote: true,
          ticketPricing: true,
        },
        where: ({ id }, { eq }) => eq(id, input.tripId),
      });

      if (!trip) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Trip doesn't exist with provided `tripId`",
        });
      }

      const pricingLocale = input.pricingLocale ?? locale;
      const plan = ticketPlanForLocale(trip.ticketPricing, pricingLocale);
      const ticketPriceSnapshot = plan && input.ticketSelection
        ? quoteTickets(plan, input.ticketSelection, pricingLocale)
        : null;
      if ((plan && !ticketPriceSnapshot) || (!plan && input.ticketSelection)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid ticket selection or missing group price." });
      }
      if (ticketPriceSnapshot && (input.expectedTicketTotal?.currency !== ticketPriceSnapshot.currency ||
        input.expectedTicketTotal.cents !== ticketPriceSnapshot.totalPriceInCents)) {
        throw new TRPCError({ code: "CONFLICT", message: "Ticket prices have changed. Refresh the page and check the new total." });
      }
      const tier = privateToursEnabled && !plan
        ? partyPrice(trip.partyPricesInCents, input.adultsCount, input.childrenCount, input.infantsCount)
        : undefined;
      if (privateToursEnabled && (trip.manualQuote || (!plan && trip.partyPricesInCents.length && tier === undefined))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This party size or pricing option cannot be booked online." });
      }
      const adultUnitPrice = tier ?? trip.adultTripPriceInCents;
      const childUnitPrice = tier ?? trip.childTripPriceInCents;
      const totalPriceInCents = ticketPriceSnapshot?.totalPriceInCents ?? (adultUnitPrice * input.adultsCount + childUnitPrice * input.childrenCount);
      const bookingCurrency = ticketPriceSnapshot?.currency ?? "USD";

      const existingBooking = await ctx.db.query.tripBooking.findFirst({
        columns: {
          id: true,
        },
        where: ({ userId, tripId, status, bookingDate }, { eq, and }) =>
          and(
            eq(userId, ctx.userId),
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

      const user = (await currentUser())!;

      const [createdBooking] = await ctx.db
        .insert(tripBooking)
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
          ticketPriceSnapshot,
          adultPriceInCents: adultUnitPrice,
          childPriceInCents: childUnitPrice,
          adultsCount: ticketPriceSnapshot?.people ?? input.adultsCount,
          childrenCount: ticketPriceSnapshot ? 0 : input.childrenCount,
          infantsCount: ticketPriceSnapshot ? 0 : input.infantsCount,
          tripId: input.tripId,
          bookingDate: input.date,
          status: trip.isConfirmationRequired ? "pending" : "accepted",
          ...attributionColumns(input.attribution),
        })
        .returning({ id: tripBooking.id });

      const bookingLink = `${env.NEXT_PUBLIC_APP_URL}/dashboard/bookings`;
      const tripLink = `${env.NEXT_PUBLIC_APP_URL}/trips/${trip.slug}`;

      const telegramTotal = totalPriceInCents / 100;
      const currencySymbol = bookingCurrency === "EUR" ? "€" : "$";

      const russianTelegramMessage = `🧾 <b>Новая бронь</b>
🆔 <b>Trip ID:</b> ${input.tripId}
👤 <b>Клиент:</b> ${input.name || user.firstName || "Guest"}
📧 <b>Email:</b> ${user.emailAddresses[0]?.emailAddress || "Не указан"}
📞 <b>Телефон:</b> ${input.phone}
🏨 <b>Отель:</b> ${input.hotelNameAddress || "Не указан"}
🚪 <b>Номер комнаты:</b> ${input.roomNumberOrSpecialRequests || "Не указан"}
🎫 <b>Тур:</b> ${trip.titleRu || trip.titleEn}
📅 <b>Дата:</b> ${input.date}
👨 <b>Взрослые:</b> ${input.adultsCount}
👧 <b>Дети:</b> ${input.childrenCount}
👶 <b>Младенцы:</b> ${input.infantsCount}
💰 <b>Сумма:</b> ${currencySymbol}${telegramTotal}
💳 <b>Оплата:</b> Наличные
🔗 <a href="${bookingLink}">Открыть в админке</a>
🌍 <a href="${tripLink}">Ссылка на тур</a>`;

      const englishTelegramMessage = `🧾 <b>New booking</b>
🆔 <b>Booking ID:</b> ${createdBooking!.id}
🎟️ <b>Trip ID:</b> ${input.tripId}
👤 <b>Client:</b> ${input.name || user.firstName || "Guest"}
📧 <b>Email:</b> ${user.emailAddresses[0]?.emailAddress || "Not provided"}
📞 <b>Phone:</b> ${input.phone}
🏨 <b>Hotel:</b> ${input.hotelNameAddress || "Not provided"}
🚪 <b>Room / Special Requests:</b> ${input.roomNumberOrSpecialRequests || "Not provided"}
🎫 <b>Trip:</b> ${trip.titleEn || trip.titleRu}
📅 <b>Date:</b> ${input.date}
👨 <b>Adults:</b> ${input.adultsCount}
👧 <b>Children:</b> ${input.childrenCount}
👶 <b>Infants:</b> ${input.infantsCount}
💰 <b>Total:</b> ${currencySymbol}${telegramTotal}
💳 <b>Payment:</b> Cash
🔗 <a href="${bookingLink}">Open in dashboard</a>
🌍 <a href="${tripLink}">Trip link</a>`;

      await sendBookingTelegramNotification({
        locale,
        russianMessage: russianTelegramMessage,
        englishMessage: englishTelegramMessage,
      });

      const tEmail = await getTranslations("General.bookingEmail.new");
      // Calculate totals for email
      const totalPeople =
        input.adultsCount + input.childrenCount + input.infantsCount;
      const emailTotal = totalPriceInCents / 100;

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
            tripTitle: trip.titleEn,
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
      const t = await getTranslations("TripDetailsPage.bookingForm");
      const locale = await getLocale();

      const trip = await ctx.db.query.trip.findFirst({
        columns: {
          id: true,
          slug: true,
          titleRu: true,
          titleEn: true,
          adultTripPriceInCents: true,
          childTripPriceInCents: true,
          isConfirmationRequired: true,
          partyPricesInCents: true,
          manualQuote: true,
          ticketPricing: true,
        },
        where: ({ id }, { eq }) => eq(id, input.tripId),
      });

      if (!trip) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Trip doesn't exist with provided `tripId`",
        });
      }

      const pricingLocale = input.pricingLocale ?? locale;
      const plan = ticketPlanForLocale(trip.ticketPricing, pricingLocale);
      const ticketPriceSnapshot = plan && input.ticketSelection
        ? quoteTickets(plan, input.ticketSelection, pricingLocale)
        : null;
      if ((plan && !ticketPriceSnapshot) || (!plan && input.ticketSelection)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid ticket selection or missing group price." });
      }
      if (ticketPriceSnapshot && (input.expectedTicketTotal?.currency !== ticketPriceSnapshot.currency ||
        input.expectedTicketTotal.cents !== ticketPriceSnapshot.totalPriceInCents)) {
        throw new TRPCError({ code: "CONFLICT", message: "Ticket prices have changed. Refresh the page and check the new total." });
      }
      const tier = privateToursEnabled && !plan
        ? partyPrice(trip.partyPricesInCents, input.adultsCount, input.childrenCount, input.infantsCount)
        : undefined;
      if (privateToursEnabled && (trip.manualQuote || (!plan && trip.partyPricesInCents.length && tier === undefined))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This party size or pricing option cannot be booked online." });
      }
      const adultUnitPrice = tier ?? trip.adultTripPriceInCents;
      const childUnitPrice = tier ?? trip.childTripPriceInCents;
      const totalPriceInCents = ticketPriceSnapshot?.totalPriceInCents ?? (adultUnitPrice * input.adultsCount + childUnitPrice * input.childrenCount);
      const bookingCurrency = ticketPriceSnapshot?.currency ?? "USD";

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

      const [createdBooking] = await ctx.db
        .insert(tripBooking)
        .values({
          userId: input.email,
          userName: input.name || null,
          userPhone: input.phone,
          userEmail: input.email,
          totalPriceInCents,
          ticketPriceSnapshot,
          adultPriceInCents: adultUnitPrice,
          childPriceInCents: childUnitPrice,
          adultsCount: ticketPriceSnapshot?.people ?? input.adultsCount,
          childrenCount: ticketPriceSnapshot ? 0 : input.childrenCount,
          infantsCount: ticketPriceSnapshot ? 0 : input.infantsCount,
          tripId: input.tripId,
          bookingDate: input.date,
          status: trip.isConfirmationRequired ? "pending" : "accepted",
          ...attributionColumns(input.attribution),
        })
        .returning({ id: tripBooking.id });

      const bookingLink = `${env.NEXT_PUBLIC_APP_URL}/dashboard/bookings`;
      const tripLink = `${env.NEXT_PUBLIC_APP_URL}/trips/${trip.slug}`;

      const telegramTotal = totalPriceInCents / 100;
      const currencySymbol = bookingCurrency === "EUR" ? "€" : "$";

      const russianTelegramMessage = `🧾 <b>Новая бронь</b>
🆔 <b>Trip ID:</b> ${input.tripId}
👤 <b>Клиент:</b> ${input.name || "Guest"}
📧 <b>Email:</b> ${input.email || "Не указан"}
📞 <b>Телефон:</b> ${input.phone}
🏨 <b>Отель:</b> ${input.hotelNameAddress || "Не указан"}
🚪 <b>Номер комнаты:</b> ${input.roomNumberOrSpecialRequests || "Не указан"}
🎫 <b>Тур:</b> ${trip.titleRu || trip.titleEn}
📅 <b>Дата:</b> ${input.date}
👨 <b>Взрослые:</b> ${input.adultsCount}
👧 <b>Дети:</b> ${input.childrenCount}
👶 <b>Младенцы:</b> ${input.infantsCount}
💰 <b>Сумма:</b> ${currencySymbol}${telegramTotal}
💳 <b>Оплата:</b> Наличные
🔗 <a href="${bookingLink}">Открыть в админке</a>
🌍 <a href="${tripLink}">Ссылка на тур</a>`;

      const englishTelegramMessage = `🧾 <b>New booking</b>
🆔 <b>Booking ID:</b> ${createdBooking!.id}
🎟️ <b>Trip ID:</b> ${input.tripId}
👤 <b>Client:</b> ${input.name || "Guest"}
📧 <b>Email:</b> ${input.email || "Not provided"}
📞 <b>Phone:</b> ${input.phone}
🏨 <b>Hotel:</b> ${input.hotelNameAddress || "Not provided"}
🚪 <b>Room / Special Requests:</b> ${input.roomNumberOrSpecialRequests || "Not provided"}
🎫 <b>Trip:</b> ${trip.titleEn || trip.titleRu}
📅 <b>Date:</b> ${input.date}
👨 <b>Adults:</b> ${input.adultsCount}
👧 <b>Children:</b> ${input.childrenCount}
👶 <b>Infants:</b> ${input.infantsCount}
💰 <b>Total:</b> ${currencySymbol}${telegramTotal}
💳 <b>Payment:</b> Cash
🔗 <a href="${bookingLink}">Open in dashboard</a>
🌍 <a href="${tripLink}">Trip link</a>`;

      await sendBookingTelegramNotification({
        locale,
        russianMessage: russianTelegramMessage,
        englishMessage: englishTelegramMessage,
      });

      const tEmail = await getTranslations("General.bookingEmail.new");

      // Calculate totals for email
      const totalPeople =
        input.adultsCount + input.childrenCount + input.infantsCount;
      const emailTotal = totalPriceInCents / 100;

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
            tripTitle: trip.titleRu,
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
      const userEmailAddress = await ctx.db.transaction(async (tx) => {
        await ctx.db
          .update(tripBooking)
          .set({
            status: "accepted",
          })
          .where(eq(tripBooking.id, input));

        const booking = await tx.query.tripBooking.findFirst({
          where: ({ id }, { eq }) => eq(id, input),
          columns: {
            id: true,
            tripId: true,
            userId: true,
            userEmail: true,
            userName: true,
          },
        });

        if (!booking) return;

        const trip = await tx.query.trip.findFirst({
          where: ({ id }, { eq }) => eq(id, booking.tripId),
          columns: {
            titleEn: true,
            titleRu: true,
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

        return booking.userEmail;
      });

      const t = await getTranslations("General.bookingEmail.accepted");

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
            tripTitle: "",
            hotelNameAddress: "",
            roomNumberOrSpecialRequests: "",
            additionalNotes: "",
            adultsCount: 0,
            childrenCount: 0,
            infantsCount: 0,
          }}
        />,
      );

      sendEmail({
        email,
        to: userEmailAddress ?? "",
        subject: t("title"),
      });

      return {
        message: "booking has been confirmed successfully",
      };
    }),
  adminCancelBooking: adminProcedure
    .input(z.number())
    .mutation(async ({ ctx, input }) => {
      const userEmailAddress = await ctx.db.transaction(async (tx) => {
        const booking = await tx.query.tripBooking.findFirst({
          where: ({ id }, { eq }) => eq(id, input),
          columns: {
            id: true,
            tripId: true,
            userId: true,
            userEmail: true,
            userName: true,
          },
        });

        if (!booking) return;

        const trip = await tx.query.trip.findFirst({
          where: ({ id }, { eq }) => eq(id, booking.tripId),
          columns: {
            titleEn: true,
            titleRu: true,
            isConfirmationRequired: true,
          },
        });

        if (!trip) return;

        if (!trip.isConfirmationRequired)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "you can only cancel bookings for confirm required trips",
          });

        await ctx.db
          .update(tripBooking)
          .set({
            status: "cancelled",
          })
          .where(eq(tripBooking.id, input));

        await tx.insert(confirmNotification).values({
          userId: booking.userId,
          tripBookingId: booking.id,
          tripTitleEn: trip.titleEn,
          tripTitleRu: trip.titleRu,
          isCancelled: true,
        });

        return booking.userEmail;
      });

      const t = await getTranslations("General.bookingEmail.rejected");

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
            tripTitle: "",
            additionalNotes: "",
            adultsCount: 0,
            childrenCount: 0,
            infantsCount: 0,
          }}
        />,
      );

      sendEmail({
        email,
        to: userEmailAddress ?? "",
        subject: t("title"),
      });

      return {
        message: "booking has been cancelled successfully",
      };
    }),
  adminMarkAsDoneBooking: adminProcedure
    .input(z.number())
    .mutation(async ({ ctx, input }) => {
      const userEmailAddress = await ctx.db.transaction(async (tx) => {
        await ctx.db
          .update(tripBooking)
          .set({
            status: "done",
          })
          .where(eq(tripBooking.id, input));

        const booking = await tx.query.tripBooking.findFirst({
          where: ({ id }, { eq }) => eq(id, input),
          columns: {
            id: true,
            tripId: true,
            userId: true,
            userEmail: true,
            userName: true,
          },
        });

        if (!booking) return;

        const trip = await tx.query.trip.findFirst({
          where: ({ id }, { eq }) => eq(id, booking.tripId),
          columns: {
            titleEn: true,
            titleRu: true,
          },
        });

        if (!trip) return;

        await tx.insert(reviewNotification).values({
          userId: booking.userId,
          tripBookingId: booking.id,
          tripTitleEn: trip.titleEn,
          tripTitleRu: trip.titleRu,
        });

        return booking.userEmail;
      });

      const t = await getTranslations("General.bookingEmail.completed");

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
            tripTitle: "",
            additionalNotes: "",
            adultsCount: 0,
            childrenCount: 0,
            infantsCount: 0,
          }}
        />,
      );

      sendEmail({
        email,
        to: userEmailAddress ?? "",
        subject: t("title"),
      });
      const bookingLink = `${env.NEXT_PUBLIC_APP_URL}/bookings/${input}`;

      await sendTelegramNotification(
        `📩 New booking confirmed\n<a href="${bookingLink}">View booking</a>`,
      );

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
        });

        await tx.update(tripBooking).set({
          isSeenByAdmin: true,
        });

        return result;
      }),
  ),
  adminDelete: adminProcedure
    .input(z.number())
    .mutation(async ({ ctx, input }) => {
      await ctx.db.delete(tripBooking).where(eq(tripBooking.id, input));

      return {
        message: "Deleted Successfully",
      };
    }),
  adminDeleteAcceptedBulk: adminProcedure.mutation(async ({ ctx }) => {
    const deleted = await ctx.db
      .delete(tripBooking)
      .where(eq(tripBooking.status, "accepted" as const));

    return {
      message: "All accepted bookings deleted successfully",
      count:
        (deleted as unknown as { rowCount?: number }).rowCount ?? undefined,
    };
  }),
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
  if (process.env.KIWI_DISABLE_BOOKING_NOTIFICATIONS === "true" || process.env.KIWI_PREVIEW === "true" || process.env.VERCEL_ENV === "preview") return;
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

  if (copyToAdmin && env.EMAIL_ADMIN_ADDRESS) {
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

async function sendBookingTelegramNotification({
  locale,
  russianMessage,
  englishMessage,
}: {
  locale: string;
  russianMessage: string;
  englishMessage: string;
}) {
  if (locale === "en" || locale === "de") {
    const englishChatId = env.TELEGRAM_ENGLISH_BOOKINGS_CHAT_ID;

    if (!englishChatId) {
      console.error(
        "❌ TELEGRAM_ENGLISH_BOOKINGS_CHAT_ID is missing; English booking notification was not sent",
      );
      return;
    }

    await sendTelegramNotification(englishMessage, englishChatId);
    return;
  }

  await sendTelegramNotification(russianMessage);
}

async function sendTelegramNotification(
  message: string,
  chatId = env.TELEGRAM_ADMIN_CHAT_ID,
) {
  if (process.env.KIWI_DISABLE_BOOKING_NOTIFICATIONS === "true" || process.env.KIWI_PREVIEW === "true" || process.env.VERCEL_ENV === "preview") return;
  const token = env.TELEGRAM_BOT_TOKEN;

  if (!token || !chatId) {
    console.warn("⚠️ Telegram config missing");
    return;
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: "HTML",
      }),
    });

    if (!res.ok) {
      console.error("❌ Telegram API error", await res.text());
    } else {
      console.log("📨 Sent Telegram message");
    }
  } catch (err) {
    console.error("❌ Telegram fetch error", err);
  }
}

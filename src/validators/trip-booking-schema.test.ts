import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "react";
import { render } from "@react-email/components";
import {
  tripBookingFormSchema,
  tripBookingUiFormSchema,
} from "./trip-booking-schema";
import { BookingEmail } from "@/server/api/email/booking-email";
import { buildBookingTelegramMessage } from "@/server/api/booking-telegram";

const baseApiPayload = {
  name: "Karim Guest",
  adultsCount: 2,
  childrenCount: 0,
  infantsCount: 0,
  phone: "+201001234567",
  date: "2027-01-15",
};

const baseUiPayload = {
  ...baseApiPayload,
  date: new Date("2027-01-15T00:00:00.000Z"),
};

test("booking schema requires a non-empty email", () => {
  for (const emptyEmail of ["", "   "]) {
    const apiResult = tripBookingFormSchema.safeParse({
      ...baseApiPayload,
      email: emptyEmail,
    });
    assert.equal(apiResult.success, false);
    if (!apiResult.success) {
      assert.equal(apiResult.error.flatten().fieldErrors.email?.[0], "emailRequired");
    }

    const uiResult = tripBookingUiFormSchema.safeParse({
      ...baseUiPayload,
      email: emptyEmail,
    });
    assert.equal(uiResult.success, false);
    if (!uiResult.success) {
      assert.equal(uiResult.error.flatten().fieldErrors.email?.[0], "emailRequired");
    }
  }
});

test("booking schema rejects invalid email formats", () => {
  for (const invalidEmail of ["not-an-email", "guest@", "@example.com", "guest@domain"]) {
    const apiResult = tripBookingFormSchema.safeParse({
      ...baseApiPayload,
      email: invalidEmail,
    });
    assert.equal(apiResult.success, false);
    if (!apiResult.success) {
      assert.equal(apiResult.error.flatten().fieldErrors.email?.[0], "emailInvalid");
    }

    const uiResult = tripBookingUiFormSchema.safeParse({
      ...baseUiPayload,
      email: invalidEmail,
    });
    assert.equal(uiResult.success, false);
    if (!uiResult.success) {
      assert.equal(uiResult.error.flatten().fieldErrors.email?.[0], "emailInvalid");
    }
  }
});

test("booking schema accepts and trims a valid email", () => {
  const apiResult = tripBookingFormSchema.safeParse({
    ...baseApiPayload,
    email: "  guest@example.com  ",
  });
  assert.equal(apiResult.success, true);
  if (apiResult.success) {
    assert.equal(apiResult.data.email, "guest@example.com");
  }

  const uiResult = tripBookingUiFormSchema.safeParse({
    ...baseUiPayload,
    email: "  guest@example.com  ",
  });
  assert.equal(uiResult.success, true);
  if (uiResult.success) {
    assert.equal(uiResult.data.email, "guest@example.com");
  }
});

test("localized booking email labels and validation messages match EN, RU, and DE", () => {
  const expected: Record<string, { bookingEmail: string; emailRequired: string; emailInvalid: string }> = {
    en: {
      bookingEmail: "Email",
      emailRequired: "Email is required.",
      emailInvalid: "Enter a valid email.",
    },
    ru: {
      bookingEmail: "Эл. почта",
      emailRequired: "Укажите email.",
      emailInvalid: "Неверный email.",
    },
    de: {
      bookingEmail: "E-Mail",
      emailRequired: "E-Mail fehlt.",
      emailInvalid: "Ungültige E-Mail.",
    },
  };

  for (const [locale, expectedStrings] of Object.entries(expected)) {
    const filePath = path.join(process.cwd(), "messages", `${locale}.json`);
    const messages = JSON.parse(readFileSync(filePath, "utf8")) as {
      TripDetailsPage: {
        bookingForm: {
          bookingEmail: string;
          emailRequired: string;
          emailInvalid: string;
        };
      };
    };
    const bookingForm = messages.TripDetailsPage.bookingForm;
    assert.equal(bookingForm.bookingEmail, expectedStrings.bookingEmail);
    assert.equal(bookingForm.emailRequired, expectedStrings.emailRequired);
    assert.equal(bookingForm.emailInvalid, expectedStrings.emailInvalid);
  }
});

test("BookingEmail voucher renders customer email and Telegram messages use customer-entered email", async () => {
  const customerEmail = "customer.booking@example.com";
  const html = await render(
    React.createElement(BookingEmail, {
      bookingId: 123,
      bookingLink: "https://karimtor.com/dashboard/bookings",
      translations: (key: string) => key,
      bookingData: {
        fullName: "Test Guest",
        email: customerEmail,
        phoneNumber: "+201001234567",
        bookingDate: "2027-01-15",
        numberOfPeople: 2,
        childrenCount: 0,
        adultsCount: 2,
        infantsCount: 0,
        totalAmount: 90,
        currency: "EUR",
        tripTitle: "Ras Mohamed Boat Tour",
      },
    }),
  );

  assert.match(html, />Email</);
  assert.match(html, /customer\.booking@example\.com/);

  for (const locale of ["ru", "en", "de"] as const) {
    const message = buildBookingTelegramMessage({
      locale,
      bookingId: 123,
      tripId: 10,
      tripSlug: "ras-mohamed-boat-tour",
      tripTitleRu: "Рас Мохаммед",
      tripTitleEn: "Ras Mohamed",
      tripTitleDe: "Ras Mohamed DE",
      customerName: "Test Guest",
      customerEmail,
      customerPhone: "+201001234567",
      bookingDate: "2027-01-15",
      adultsCount: 2,
      childrenCount: 0,
      infantsCount: 0,
      totalPriceInCents: 9000,
      currency: locale === "ru" ? "USD" : "EUR",
      appUrl: "https://karimtor.com",
    });
    assert.match(message, /📧 <b>Email:<\/b> customer\.booking@example\.com/);
  }
});

"use client";

import { pricingLabels } from "@/lib/dynamic-pricing-labels";
import { AdvertisedTicketPrice } from "@/components/trip-card-price";
import { DynamicTripPricePanel } from "@/components/dynamic-trip-price-panel";
import { DynamicBookingCalculator, DynamicQuoteSummary } from "@/components/dynamic-booking-calculator";
import { quoteDynamic, type CustomerDynamicPricing, type DynamicAdvertisedPrice, type DynamicSelection } from "@/lib/dynamic-pricing";
import { pickupCurrency, pickupFee, pickupLabels, type PickupOption } from "@/lib/pickup-pricing";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { TrackedContactLink } from "@/components/tracked-contact-link";
import { WHATSAPP_HREF } from "@/lib/contact";
import { partyPrice, privateTourLabels, privateToursEnabled, quoteLabel } from "@/lib/private-tours";
import { packageTotal, quoteTickets, type GroupPackage, ticketPlanForLocale, type TicketPlan, type TicketPricing, type TicketSelection } from "@/lib/ticket-pricing";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/trpc/react";
import {
  tripBookingUiFormSchema,
  TripBookingFormValues,
} from "@/validators/trip-booking-schema";
import { days } from "@/validators/trip-schema";
import { useAuth } from "@clerk/nextjs";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import {
  serializeAttribution,
  trackBookingComplete,
  trackBookingStart,
} from "@/lib/attribution-tracking";
import {
  BookLock,
  CalendarIcon,
  FileText,
  Loader2,
  MessageCircleQuestion,
  ShieldCheck,
  Star,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { registerBookingModalOpener } from "@/lib/floating-booking-bridge";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { useLocale } from "next-intl";
import { formatRating } from "@/lib/utils";
import { TripPrice } from "@/components/trip-price";
import { groupCardPriceLabel, type groupCardPrice } from "@/lib/group-card-price";
interface BookingFormProps {
  dynamic?: boolean;
  advertised?: DynamicAdvertisedPrice;
  dynamicPricing?: CustomerDynamicPricing;
  ticketPricing: TicketPricing | null;
  partyPrices: number[];
  manualQuote: boolean;
  confirmation: boolean;
  duration: string;
  availableDays: (typeof days)[number][];
  tripId: number;
  reviewsCount: number;
  reviewsValue: number;
  adultPrice: number;
  standardCurrency?: "USD" | "EUR";
  groupStartingPrice: ReturnType<typeof groupCardPrice>;
  groupPackage?: GroupPackage;
  availablePickupAreas: PickupOption[];
  originalPrice?: number | null;
  childAge: string;
  infantAge: string;
  childPrice: number | null;
}

const BookingForm = ({
  dynamic,
  advertised,
  dynamicPricing,
  ticketPricing,
  partyPrices,
  manualQuote,
  confirmation,
  duration,
  availableDays,
  tripId,
  reviewsCount,
  reviewsValue,
  adultPrice,
  standardCurrency,
  groupStartingPrice,
  groupPackage,
  availablePickupAreas,
  originalPrice,
  childPrice,
  childAge,
  infantAge,
}: BookingFormProps) => {
  const t = useTranslations("TripDetailsPage.bookingForm");
  const locale = useLocale();
  const ticketPlan = ticketPlanForLocale(ticketPricing, locale);
  const quoteOnly = dynamic ? !dynamicPricing : privateToursEnabled && manualQuote;
  const tierPrices = privateToursEnabled ? partyPrices : [];
  const minimumTierPrice = tierPrices.length ? Math.min(...tierPrices) / 100 : undefined;
  const { isSignedIn, isLoaded } = useAuth();
  const resolvedStandardCurrency =
    standardCurrency ?? (locale === "en" || locale === "de" ? "EUR" : "USD");
  const resolvedStandardSymbol = resolvedStandardCurrency === "EUR" ? "€" : "$";
  const mappedDays = availableDays.map((item) => days.indexOf(item));

  // const {mutate: testMutate} = api.tripBooking.testEmail.useMutation({
  //   onSuccess: () => {
  //     console.log('===>>> Sent');
  //   },
  //   onError: (err) => {
  //     console.log('==>> Failed', err?.message);
  //   },
  // });
  return (
    <Card className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-lg">
      <CardContent className="space-y-0 p-0">
        {/* <Button onClick={() => testMutate()}>Test Email</Button> */}
        {/* Price Header Section */}
        {(dynamic || !quoteOnly && (groupStartingPrice || !ticketPlan)) && <div className="px-6 pb-4 pt-6">
          <div className="space-y-2">
            {dynamic ? (
              dynamicPricing && dynamicPricing.plan.tickets.length > 0 ? (
                <DynamicTripPricePanel
                  plan={dynamicPricing.plan}
                  locale={dynamicPricing.locale}
                />
              ) : advertised ? (
                <AdvertisedTicketPrice price={advertised} locale={locale} />
              ) : (
                <span className="font-semibold">{quoteLabel(locale)}</span>
              )
            ) : <div className="space-y-3">
              {!groupStartingPrice && <div className="text-lg text-gray-500">{t("priceFrom")}</div>}
              {groupStartingPrice ? (
                <div className="text-lg font-semibold text-primary">
                  {groupStartingPrice.kind === "price" ? groupCardPriceLabel(groupStartingPrice, locale) : quoteLabel(locale)}
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-md font-semibold text-gray-500">{t("perPerson")}</span>
                  <TripPrice
                    currency={minimumTierPrice === undefined ? resolvedStandardSymbol : "$"}
                    salePrice={minimumTierPrice ?? adultPrice}
                    originalPrice={minimumTierPrice === undefined ? originalPrice : null}
                    align="end"
                  />
                </div>
              )}
              {/* Child Price - only show if not null */}
              {!groupStartingPrice && minimumTierPrice === undefined && childPrice !== null && (
                <div className="flex items-center justify-between">
                  <span className="text-md font-semibold text-gray-500">
                    {t("perChild")} ({childAge})
                  </span>
                  <span className="text-lg font-semibold text-primary">
                    {resolvedStandardSymbol}
                    {childPrice}
                  </span>
                </div>
              )}

              {/* Infant Price - only show if not null */}
              {!ticketPlan && !!infantAge.trim() && (
                <div className="flex items-center justify-between">
                  <span className="text-md font-semibold text-green-600">
                    {t("free")}
                  </span>
                  <span className="text-md font-semibold text-gray-500">
                    {t("perInfant")} ({infantAge})
                  </span>
                </div>
              )}
            </div>}

            <div className="flex items-center gap-1">
              <CalendarIcon className="h-4 w-4 text-gray-400" />
              <span className="text-md text-gray-500">{duration}</span>
            </div>

            {reviewsValue !== 0 && reviewsCount !== 0 ? (
              <div className="flex items-center gap-2">
                <div className="flex">
                  {Array(5)
                    .fill(null)
                    .map((_, i) => (
                      <Star
                        key={i}
                        className={`h-4 w-4 ${i < Math.floor(reviewsValue) ? "fill-yellow-400 text-yellow-400" : "fill-gray-200 text-gray-200"}`}
                      />
                    ))}
                </div>
                <span className="text-sm text-gray-500">
                  {formatRating(reviewsValue)} (
                  {t("reviewCount", { count: reviewsCount })})
                </span>
              </div>
            ) : null}
          </div>
        </div>
        }
        {/* Action Buttons */}
        <div className="space-y-3 px-6">
          {!quoteOnly && <BookingSubmitDialog
            dynamicPricing={dynamicPricing}
            ticketPlan={ticketPlan}
            groupPackage={groupPackage}
            availablePickupAreas={availablePickupAreas}
            partyPrices={privateToursEnabled ? partyPrices : []}
            confirmation={confirmation}
            mappedDays={mappedDays}
            adultPrice={adultPrice}
            standardCurrency={resolvedStandardCurrency}
            childPrice={childPrice}
            childAge={childAge}
            infantAge={infantAge}
            tripId={tripId}
            isSignedIn={isSignedIn}
            locale={locale}
          />}
          {/* ) : (
        <SignInButton>
          <Button 
            variant="outline" 
            disabled={!isLoaded} 
            className="w-full bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-semibold py-4 px-6 rounded-full border-0 transition-all duration-200 shadow-lg hover:shadow-xl transform hover:scale-105"
          >
            {isLoaded ? (
              <>
                <Lock className="mr-2 h-4 w-4" />
                {t("signInFirstly")}
              </>
            ) : (
              t("loading")
            )}
          </Button>
        </SignInButton>
      )} */}

          {/* WhatsApp Contact Button */}
          <TrackedContactLink
            channel="whatsapp"
            ctaLocation="booking_form"
            tripId={tripId}
            href={WHATSAPP_HREF}
            className="flex w-full transform items-center justify-center gap-3 rounded-full bg-green-500 px-6 py-4 font-medium text-white shadow-md transition-all duration-200 hover:scale-105 hover:bg-green-600 hover:shadow-lg"
          >
            <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.488" />
            </svg>
            {quoteOnly ? quoteLabel(locale) : t("contactViaWhatsApp")}
          </TrackedContactLink>
        </div>
        {/* Features Section */}
        <div className="space-y-2 border-t border-gray-50 px-6 py-2">
          {/* Safe Payment */}
          <div className="flex flex-col items-center text-center">
            <div className="flex h-16 w-16 items-center justify-center">
              <ShieldCheck className="w text-gray-500" />
            </div>
            <h3 className="font-semibold text-gray-900">{t("safePayment")}</h3>
            <p className="text-sm text-gray-500">
              {t("safePaymentDescription")}
            </p>
          </div>
          <hr />

          {/* No Hidden Fees */}
          <div className="flex flex-col items-center text-center">
            <div className="flex h-16 w-16 items-center justify-center">
              <BookLock className="text-gray-500" />
            </div>
            <h3 className="font-semibold text-gray-900">{t("noHiddenFees")}</h3>
            <p className="text-sm text-gray-500">
              {t("noHiddenFeesDescription")}
            </p>
          </div>
          <hr />

          {/* Official Partner */}
          <div className="flex flex-col items-center text-center">
            <div className="flex h-16 w-16 items-center justify-center">
              <FileText className="text-gray-500" />
            </div>
            <h3 className="font-semibold text-gray-900">
              {t("officialPartner")}
            </h3>
            <p className="text-sm text-gray-500">
              {t("officialPartnerDescription")}
            </p>
          </div>
          <hr />

          {/* Trusted Help Center */}
          <div className="flex flex-col items-center pb-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center">
              <MessageCircleQuestion className="text-gray-500" />
            </div>
            <h3 className="font-semibold text-gray-900">
              {t("trustedHelpCenter")}
            </h3>
            <p className="text-sm text-gray-500">
              {t("trustedHelpCenterDescription")}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

interface BookingSubmitDialog {
  dynamicPricing?: CustomerDynamicPricing;
  ticketPlan?: TicketPlan;
  groupPackage?: GroupPackage;
  availablePickupAreas: PickupOption[];
  partyPrices: number[];
  confirmation: boolean;
  mappedDays: number[];
  tripId: number;
  adultPrice: number;
  standardCurrency: "USD" | "EUR";
  childAge: string;
  infantAge: string;
  childPrice: number | null;
  isSignedIn: boolean | undefined;
  locale: string;
}

const BookingSubmitDialog = ({
  dynamicPricing,
  ticketPlan,
  groupPackage,
  availablePickupAreas,
  partyPrices,
  confirmation,
  mappedDays,
  tripId,
  adultPrice,
  standardCurrency,
  childPrice,
  childAge,
  infantAge,
  isSignedIn,
  locale,
}: BookingSubmitDialog) => {
  const t = useTranslations("TripDetailsPage.bookingForm");
  const pricingText = pricingLabels(locale);

  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [pickupId, setPickupId] = useState(availablePickupAreas[0]?.destinationId);
  const [ticketSelection, setTicketSelection] = useState<TicketSelection>({});
  const [dynamicSelection, setDynamicSelection] = useState<DynamicSelection>({ lines: [] });
  const dynamicQuote = dynamicPricing ? quoteDynamic(dynamicPricing.plan, dynamicSelection, dynamicPricing.locale) : null;
  const ticketQuote = ticketPlan ? quoteTickets(ticketPlan, ticketSelection, locale, groupPackage) : null;
  const bookingTicketQuote = dynamicQuote ?? ticketQuote;
  const ticketMoney = new Intl.NumberFormat(locale, { style: "currency", currency: groupPackage?.currency ?? ticketPlan?.currency ?? "USD" });
  const invalidTickets = ({ ru: "Выберите доступное количество билетов.", de: "Wählen Sie eine verfügbare Ticketanzahl.", en: "Select an available number of tickets." } as Record<string, string>)[locale] ?? "Select an available number of tickets.";

  const { toast } = useToast();

  const createBookingMutation = isSignedIn
    ? api.tripBooking.create.useMutation
    : api.tripBooking.createAnonymously.useMutation;

  const { mutate: createBooking, isPending } = createBookingMutation({
    onSuccess: ({ message, bookingId, bookingValue, currency, productId }) => {
      trackBookingComplete({
        bookingId,
        value: bookingValue,
        currency,
        productId,
      });
      toast({
        title: t("success"),
        description: message,
        variant: "default",
      });

      // Reset form and close dialog
      form.reset({
        name: "",
        adultsCount: 1,
        childrenCount: 0,
        infantsCount: 0,
        phone: "",
        email: "",
        date: undefined,
      });
      setTicketSelection({});
      setDynamicSelection({ lines: [] });
      setOpen(false);
    },
    onError: ({ message }) => {
      toast({
        title: t("error"),
        description: message,
        variant: "destructive",
      });
    },
  });

  const bookingFormSchema = useMemo(
    () =>
      tripBookingUiFormSchema.extend({
        email: z
          .string()
          .trim()
          .min(1, t("emailRequired"))
          .email(t("emailInvalid")),
      }),
    [t],
  );

  // Initialize the form
  const form = useForm<TripBookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: {
      name: "",
      adultsCount: 1,
      childrenCount: 0,
      infantsCount: 0,
      phone: "",
      email: "",
      hotelNameAddress: "",
      roomNumberOrSpecialRequests: "",
    },
  });

  // Get the current traveler counts for price calculation
  const adults = form.watch("adultsCount") || 1;
  const children = form.watch("childrenCount") || 0;
  const infants = form.watch("infantsCount") || 0;

  // Calculate total price based on traveler types
  const paid = adults + children;
  const groupTotal = !dynamicPricing && groupPackage && !ticketPlan ? packageTotal(groupPackage, paid, paid + infants) : undefined;
  const tier = dynamicPricing || groupPackage ? undefined : partyPrice(partyPrices, adults, children, infants);
  const adultUnit = tier === undefined ? adultPrice : tier / 100;
  const childUnit = tier === undefined ? (childPrice ?? 0) : tier / 100;
  const adultTotal = dynamicPricing ? 0 : adultUnit * adults;
  const childTotal = dynamicPricing ? 0 : childUnit * children;
  const totalPrice = dynamicPricing ? undefined : (adultTotal + childTotal).toFixed(2);
  const currencySymbol = partyPrices.length === 0 && standardCurrency === "EUR" ? "€" : "$";
  const expectedGroupTotal = typeof groupTotal === "number" && groupPackage
    ? { cents: groupTotal, currency: groupPackage.currency } : undefined;

  const pickup = availablePickupAreas.find(({ destinationId }) => destinationId === pickupId);
  const pickupText = pickupLabels(locale);
  const feeCurrency = pickupCurrency(locale);
  const pickupMoney = new Intl.NumberFormat(locale, { style: "currency", currency: feeCurrency });
  const fee = pickup ? pickupFee(pickup, feeCurrency) : 0;
  const baseInCents = bookingTicketQuote?.totalPriceInCents ?? groupTotal ??
    (totalPrice === undefined ? undefined : Math.round(Number(totalPrice) * 100));
  const expectedPickupTotal = pickup && baseInCents !== undefined
    ? { currency: feeCurrency, cents: baseInCents + fee } : undefined;

  const handleIncreaseCount = (
    field: "adultsCount" | "childrenCount" | "infantsCount",
  ) => {
    const current = form.getValues(field) || 0;
    const max = groupPackage?.capacity ?? 10;
    if (current < max && (groupPackage ? adults + children + infants < groupPackage.capacity : !partyPrices.length || adults + children + infants < partyPrices.length)) {
      form.setValue(field, current + 1, { shouldValidate: true });
    }
  };

  const handleDecreaseCount = (
    field: "adultsCount" | "childrenCount" | "infantsCount",
  ) => {
    const current = form.getValues(field) || 0;
    const min = field === "adultsCount" ? 1 : 0;
    if (current > min) {
      form.setValue(field, current - 1, { shouldValidate: true });
    }
  };

  const invalidSelection = !!(ticketPlan || dynamicPricing) && !bookingTicketQuote;

  function onSubmit(data: TripBookingFormValues) {
    if (isPending || groupTotal === null || invalidSelection || (availablePickupAreas.length && !pickup)) return;

    const normalizedEmail = data.email.trim();
    if (!normalizedEmail) {
      form.setError("email", {
        type: "required",
        message: t("emailRequired"),
      });
      return;
    }

    const bookingLocale = locale as "en" | "ru" | "de" | "tr";
    createBooking({
      ...data,
      date: format(data.date, "yyyy-MM-dd"),
      tripId,
      email: normalizedEmail,
      attribution: serializeAttribution(),
      bookingLocale,
      pricingLocale: bookingLocale,
      ...(pickup ? { pickupDestinationId: pickup.destinationId, expectedPickupTotal } : {}),
      ...(expectedGroupTotal ? { expectedTicketTotal: expectedGroupTotal } : {}),
      ...(bookingTicketQuote ? {
        ...(dynamicPricing ? { dynamicSelection, pricingRevision: dynamicPricing.revision } : { ticketSelection }),
        expectedTicketTotal: { currency: bookingTicketQuote.currency, cents: bookingTicketQuote.totalPriceInCents },
        adultsCount: bookingTicketQuote.people,
        childrenCount: 0,
        infantsCount: 0,
      } : {}),
    });
  }

  console.log("isPending", form?.formState?.errors);

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (isPending) return;

      setOpen(nextOpen);
      if (nextOpen) trackBookingStart();
    },
    [isPending],
  );

  useEffect(() => {
    return registerBookingModalOpener(() => {
      if (!triggerRef.current || triggerRef.current.offsetParent === null) {
        return false;
      }
      handleDialogOpenChange(true);
      return true;
    });
  }, [handleDialogOpenChange]);

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
    >
      <DialogTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          id={`book-trip-open-dialog-id-${tripId}`}
          className="w-full rounded-full py-6"
        >
          {privateToursEnabled && confirmation ? privateTourLabels(locale).request : t("bookNow")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-screen overflow-y-auto sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t("dialogTitle")}</DialogTitle>
          <DialogDescription>{t("dialogDescription")}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            id={`book-trip-form-id-${tripId}`}
            noValidate
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="date"
              render={({ field, fieldState }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>{t("bookingDate")}</FormLabel>
                  <Popover
                    open={isCalendarOpen}
                    onOpenChange={setIsCalendarOpen}
                  >
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant={
                            fieldState.invalid ? "destructive" : "outline"
                          }
                          className={`w-full justify-start text-left font-normal ${fieldState.invalid ? "border-red-500" : ""}`}
                        >
                          {field.value
                            ? format(field.value, "PPP")
                            : t("selectDate")}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        disabled={(d) =>
                          d < new Date() || !mappedDays.includes(d.getDay())
                        }
                        onSelect={(d) => {
                          if (!d) return;

                          form.setValue("date", d);
                          setIsCalendarOpen(false);
                        }}
                        autoFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="phone"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("phoneNumber")}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="+1 (555) 123-4567"
                      {...field}
                      className={fieldState.invalid ? "border-red-500" : ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("bookingEmail")}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="email@example.com"
                      {...field}
                      className={fieldState.invalid ? "border-red-500" : ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("name")}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={pricingText.fullName}
                      {...field}
                      className={fieldState.invalid ? "border-red-500" : ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div>
              <FormField
                control={form.control}
                name="hotelNameAddress"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{pricingText.hotel}</FormLabel>
                    <FormControl>
                      <Input
                        placeholder={pricingText.hotel}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="roomNumberOrSpecialRequests"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{pricingText.room}</FormLabel>
                    <FormControl>
                      <Input
                        placeholder={pricingText.room}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Label className="mb-2 block text-sm font-medium">
                {t("travelersCount")}
              </Label>
              {dynamicPricing ? (
                <DynamicBookingCalculator plan={dynamicPricing.plan} locale={dynamicPricing.locale}
                  value={dynamicSelection} onChange={setDynamicSelection} />
              ) : ticketPlan ? (
                <Card className="space-y-3 p-3">
                  {ticketPlan.categories.map((category) => {
                    const label = category.labels[locale as keyof typeof category.labels] ?? category.labels.en ?? category.labels.ru;
                    return (
                      <label key={category.id} className="flex items-center justify-between gap-3">
                        <span>{label} <span className="text-sm text-muted-foreground">({category.minAge}{category.maxAge === null ? "+" : `–${category.maxAge}`})</span></span>
                        <Input className="w-20" type="number" min={0} max={50} step={1} value={ticketSelection[category.id] ?? 0} onChange={(event) => setTicketSelection({ ...ticketSelection, [category.id]: Number(event.target.value) })} />
                      </label>
                    );
                  })}
                </Card>
              ) : <Card className="space-y-3 p-3">
                <FormField
                  control={form.control}
                  name="adultsCount"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">{t("adults")}</p>
                        </div>
                        <div className="flex items-center">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 w-7 p-0"
                            onClick={() => handleDecreaseCount("adultsCount")}
                            disabled={field.value <= 1}
                          >
                            -
                          </Button>
                          <FormControl>
                            <div className="w-8 text-center">
                              <span className="text-sm font-medium">
                                {field.value}
                              </span>
                              <Input
                                type="hidden"
                                {...field}
                                onChange={(e) => {
                                  const value = Number.parseInt(e.target.value);
                                  field.onChange(isNaN(value) ? 1 : value);
                                }}
                              />
                            </div>
                          </FormControl>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 w-7 p-0"
                            onClick={() => handleIncreaseCount("adultsCount")}
                            disabled={field.value >= (groupPackage?.capacity ?? 10) || !!groupPackage && paid + infants >= groupPackage.capacity}
                          >
                            +
                          </Button>
                        </div>
                      </div>
                    </FormItem>
                  )}
                />

                {childPrice !== null && (
                  <FormField
                    control={form.control}
                    name="childrenCount"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium">
                              {t("children")}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {childAge}
                            </p>
                          </div>
                          <div className="flex items-center">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 w-7 p-0"
                              onClick={() =>
                                handleDecreaseCount("childrenCount")
                              }
                              disabled={field.value <= 0}
                            >
                              -
                            </Button>
                            <FormControl>
                              <div className="w-8 text-center">
                                <span className="text-sm font-medium">
                                  {field.value}
                                </span>
                                <Input
                                  type="hidden"
                                  {...field}
                                  onChange={(e) => {
                                    const value = Number.parseInt(
                                      e.target.value,
                                    );
                                    field.onChange(isNaN(value) ? 0 : value);
                                  }}
                                />
                              </div>
                            </FormControl>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 w-7 p-0"
                              onClick={() =>
                                handleIncreaseCount("childrenCount")
                              }
                              disabled={field.value >= (groupPackage?.capacity ?? 10) || !!groupPackage && paid + infants >= groupPackage.capacity}
                            >
                              +
                            </Button>
                          </div>
                        </div>
                      </FormItem>
                    )}
                  />
                )}

                {!!infantAge.trim() && (
                  <FormField
                    control={form.control}
                    name="infantsCount"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium">
                              {t("infants")}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {infantAge}
                            </p>
                          </div>
                          <div className="flex items-center">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 w-7 p-0"
                              onClick={() =>
                                handleDecreaseCount("infantsCount")
                              }
                              disabled={field.value <= 0}
                            >
                              -
                            </Button>
                            <FormControl>
                              <div className="w-8 text-center">
                                <span className="text-sm font-medium">
                                  {field.value}
                                </span>
                                <Input
                                  type="hidden"
                                  {...field}
                                  onChange={(e) => {
                                    const value = Number.parseInt(
                                      e.target.value,
                                    );
                                    field.onChange(isNaN(value) ? 0 : value);
                                  }}
                                />
                              </div>
                            </FormControl>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 w-7 p-0"
                              onClick={() =>
                                handleIncreaseCount("infantsCount")
                              }
                              disabled={field.value >= (groupPackage?.capacity ?? 10) || !!groupPackage && paid + infants >= groupPackage.capacity}
                            >
                              +
                            </Button>
                          </div>
                        </div>
                      </FormItem>
                    )}
                  />
                )}
              </Card>}
            </div>

            {availablePickupAreas.length > 0 && (
              <label className="grid gap-1 text-sm font-medium">
                {pickupText.area}
                <select className="rounded-md border bg-background p-2" value={pickupId ?? ""}
                  onChange={(event) => setPickupId(Number(event.target.value))}>
                  {availablePickupAreas.map((area) => {
                    const amount = pickupFee(area, feeCurrency);
                    return <option key={area.destinationId} value={area.destinationId}>
                      {area.label} · {amount ? pickupMoney.format(amount / 100) : pickupText.free}
                    </option>;
                  })}
                </select>
              </label>
            )}

            {dynamicPricing ? (
              <DynamicQuoteSummary quote={dynamicQuote} locale={dynamicPricing.locale} pickup={!!pickup} />
            ) : ticketPlan ? (
              <Card className="space-y-2 p-3" aria-live="polite">
                {ticketQuote ? <>
                  {ticketQuote.items.map((item) => (
                    <div key={item.id} className="flex justify-between gap-3">
                      <span>{item.label} ({item.quantity}) × {item.unitPriceInCents * item.quantity !== item.subtotalInCents && "≈ "}{ticketMoney.format(item.unitPriceInCents / 100)}</span>
                      <span>{ticketMoney.format(item.subtotalInCents / 100)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t pt-2 font-bold"><span>{pickup ? pickupText.subtotal : t("total")}</span><span>{ticketMoney.format(ticketQuote.totalPriceInCents / 100)} · {ticketQuote.currency}</span></div>
                </> : <p>{invalidTickets}</p>}
              </Card>
            ) : groupPackage ? (
              <Card className="space-y-2 p-3" aria-live="polite">
                {groupTotal == null ? <p>{invalidTickets}</p> : <>
                  <div>{paid} × {groupTotal % paid !== 0 && "≈ "}{ticketMoney.format(groupTotal / paid / 100)}</div>
                  {infants > 0 && <div>{t("infants")} ({infants}) · {t("free")}</div>}
                  <div className="flex justify-between border-t pt-2 font-bold">
                    <span>{pickup ? pickupText.subtotal : t("total")}</span><span>{ticketMoney.format(groupTotal / 100)} · {groupPackage.currency}</span>
                  </div>
                </>}
              </Card>
            ) : <Card className="space-y-2 p-3">
              <div className="space-y-1 text-sm">
                {adults > 0 && (
                  <div className="flex items-center justify-between">
                    <span>
                      {t("adults")} ({adults}) &times;{" "}
                      {currencySymbol}
                      {adultUnit}
                    </span>
                    <span>
                      {currencySymbol}
                      {adultTotal.toFixed(2)}
                    </span>
                  </div>
                )}
                {children > 0 && (
                  <div className="flex items-center justify-between">
                    <span>
                      {t("children")} ({children}) &times;{" "}
                      {currencySymbol}
                      {childUnit}
                    </span>
                    <span>
                      {currencySymbol}
                      {childTotal.toFixed(2)}
                    </span>
                  </div>
                )}
                {infants > 0 && (
                  <div className="flex items-center justify-between">
                    <span>
                      {t("infants")} ({infants}) &times; {t("free")}
                    </span>
                    <span>{t("free")}</span>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between border-t pt-2">
                <span className="font-bold">{pickup ? pickupText.subtotal : t("total")}</span>
                <span className="font-bold">
                  {currencySymbol}
                  {totalPrice}
                </span>
              </div>
            </Card>}

            {pickup && expectedPickupTotal && !invalidSelection && groupTotal !== null && (
              <Card className="space-y-2 p-3" aria-live="polite">
                <div className="flex justify-between gap-3">
                  <span>{pickupText.fee} · {pickup.label}</span>
                  <span>{fee ? pickupMoney.format(fee / 100) : pickupText.free}</span>
                </div>
                <div className="flex justify-between border-t pt-2 font-bold">
                  <span>{t("total")}</span><span>{pickupMoney.format(expectedPickupTotal.cents / 100)}</span>
                </div>
              </Card>
            )}


            <DialogFooter>
              <Button
                id={`book-trip-inside-dialog-id-${tripId}`}
                disabled={isPending || groupTotal === null || invalidSelection || (!!availablePickupAreas.length && !pickup)}
                type="submit"
                className="w-full"
              >
                {t("completeBooking")}
                {isPending && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
              </Button>
            </DialogFooter>
            <p className="text-center text-sm text-muted-foreground">
              {t("noCharge")}
            </p>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default BookingForm;

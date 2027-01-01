"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Star, Trash2 } from "lucide-react";
import {
  DynamicBookingCalculator,
  DynamicQuoteSummary,
} from "@/components/dynamic-booking-calculator";
import { AdvertisedTicketPrice } from "@/components/trip-card-price";
import { Button } from "@/components/ui/button";
import { PricingNumberInput } from "@/components/pricing-number-input";
import { Input } from "@/components/ui/input";
import {
  activationIssues,
  advertisedTicket,
  dynamicPricingSchema,
  needsAge,
  pricingCurrencies,
  quoteDynamic,
  selectionModes,
  supportsAgeLimits,
  ticketCategories,
  ticketCategory,
  ticketMethods,
  type DynamicPricing,
  type DynamicSelection,
  type PricingLocale,
  type PricingMarket,
  type PricingTicket,
  type TicketCategory,
} from "@/lib/dynamic-pricing";
import { formatTicketAgeRange } from "@/lib/dynamic-pricing-labels";
import { quoteLabel } from "@/lib/private-tours";
import { api } from "@/trpc/react";

const methods = {
  person: "Per Person",
  group: "Per Group",
  unit: "Per Unit",
  supplement: "Additional Service",
};
const modes = {
  combine: "Combine multiple tickets",
  alternative: "Select one alternative program",
  automatic: "Automatic by participant count",
};
const categories: Record<TicketCategory, string> = {
  general: "General admission (Adult / Standard)",
  child: "Child",
  infant: "Infant",
};
const selectClass = "w-full rounded-md border bg-background p-2 text-sm";

export function emptyDynamicPricing(quoteOnly = false): DynamicPricing {
  return {
    quoteOnly,
    ru: { tickets: [], mode: "combine" },
    enDe: { tickets: [], mode: "combine" },
  };
}

export function DynamicPricingEditor({
  value,
  onChange,
}: {
  value: DynamicPricing;
  onChange: (value: DynamicPricing) => void;
}) {
  const [market, setMarket] = useState<PricingMarket>("ru");
  const [internationalLocale, setInternationalLocale] = useState<"en" | "de">(
    "en",
  );
  const [selection, setSelection] = useState<DynamicSelection>({ lines: [] });
  const { data: savedSuggestions = [] } = api.trip.ticketLabelSuggestions.useQuery();
  const locale: PricingLocale = market === "ru" ? "ru" : internationalLocale;
  const plan = value[market];
  const currency = pricingCurrencies[market];
  const advertised = advertisedTicket(plan, market);
  const quote = quoteDynamic(plan, selection, locale);
  const issues = activationIssues(value);
  const languages =
    market === "ru" ? (["ru"] as const) : (["en", "de"] as const);

  function changePlan(next: typeof plan) {
    onChange({ ...value, [market]: next });
    setSelection({ lines: [] });
  }

  function editTicket(id: string, patch: Partial<PricingTicket>) {
    changePlan({
      ...plan,
      tickets: plan.tickets.map((ticket) =>
        ticket.id === id ? { ...ticket, ...patch } : ticket,
      ),
    });
  }

  function moveTicket(index: number, direction: number) {
    const tickets = [...plan.tickets];
    const next = index + direction;
    [tickets[index], tickets[next]] = [tickets[next]!, tickets[index]!];
    changePlan({ ...plan, tickets });
  }

  function addTicket(copy?: PricingTicket, index = plan.tickets.length - 1) {
    const id = crypto.randomUUID();
    const ticket: PricingTicket = copy
      ? {
          ...copy,
          id,
          labels: Object.fromEntries(
            Object.entries(copy.labels).map(([key, name]) => [
              key,
              name ? `${name.slice(0, 93)} (copy)` : name,
            ]),
          ),
        }
      : { id, labels: {}, method: "person", category: "general", price: 0 };
    const tickets = [...plan.tickets];
    tickets.splice(index + 1, 0, ticket);
    changePlan({ ...plan, tickets });
  }

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={value.quoteOnly}
          onChange={(event) =>
            onChange({ ...value, quoteOnly: event.target.checked })
          }
        />
        Price on Request
      </label>
      {value.quoteOnly ? (
        <p className="rounded-lg border p-4 text-sm">{quoteLabel(locale)}</p>
      ) : (
        <>
          <div
            role="group"
            aria-label="Pricing markets"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                ["ru", "Russian — USD"],
                ["enDe", "English / German — EUR"],
              ] as const
            ).map(([key, label]) => (
              <Button
                type="button"
                key={key}
                variant={market === key ? "default" : "outline"}
                aria-pressed={market === key}
                onClick={() => {
                  setMarket(key);
                  setSelection({ lines: [] });
                }}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,0.7fr)]">
            <div className="min-w-0 space-y-3">
              <label className="grid gap-1 text-sm font-medium">
                Booking selection
                <select
                  className={selectClass}
                  value={plan.mode}
                  onChange={(event) =>
                    changePlan({
                      ...plan,
                      mode: event.target.value as typeof plan.mode,
                    })
                  }
                >
                  {selectionModes.map((mode) => (
                    <option key={mode} value={mode}>
                      {modes[mode]}
                    </option>
                  ))}
                </select>
              </label>
              {plan.tickets.map((ticket, index) => {
                const name = ticket.labels[languages[0]] || "New ticket";
                const starred = plan.advertisedId === ticket.id;
                const canAdvertise =
                  ticket.method !== "supplement" &&
                  !ticket.restricted &&
                  ticket.price > 0;
                const category = ticketCategory(ticket);
                const allowAgeLimits = supportsAgeLimits(ticket);
                const patch = (change: Partial<PricingTicket>) =>
                  editTicket(ticket.id, change);
                return (
                  <article
                    className="space-y-3 rounded-lg border bg-card p-3"
                    key={ticket.id}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="break-words font-semibold [overflow-wrap:anywhere]">
                        {name}
                      </h4>
                      <div className="flex flex-wrap gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          aria-label={`Advertise ${name}`}
                          title="Main advertised ticket"
                          aria-pressed={starred}
                          disabled={!canAdvertise && !starred}
                          onClick={() =>
                            changePlan({
                              ...plan,
                              advertisedId: starred ? undefined : ticket.id,
                            })
                          }
                        >
                          <Star
                            className={
                              starred
                                ? "size-4 fill-amber-400 text-amber-600"
                                : "size-4"
                            }
                          />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          aria-label={`Move ${name} up`}
                          disabled={index === 0}
                          onClick={() => moveTicket(index, -1)}
                        >
                          <ArrowUp className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          aria-label={`Move ${name} down`}
                          disabled={index === plan.tickets.length - 1}
                          onClick={() => moveTicket(index, 1)}
                        >
                          <ArrowDown className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          aria-label={`Duplicate ${name}`}
                          onClick={() => addTicket(ticket, index)}
                        >
                          <Copy className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          aria-label={`Delete ${name}`}
                          onClick={() =>
                            changePlan({
                              ...plan,
                              advertisedId: starred
                                ? undefined
                                : plan.advertisedId,
                              tickets: plan.tickets
                                .filter(({ id }) => id !== ticket.id)
                                .map((item) =>
                                  item.requiredBase === ticket.id
                                    ? { ...item, requiredBase: undefined }
                                    : item,
                                ),
                            })
                          }
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {languages.map((language) => (
                        <label key={language} className="grid gap-1 text-sm">
                          Ticket name ({language.toUpperCase()})
                          <Input
                            list={`ticket-label-suggestions-${language}`}
                            maxLength={100}
                            value={ticket.labels[language] ?? ""}
                            onChange={(event) =>
                              patch({
                                labels: {
                                  ...ticket.labels,
                                  [language]: event.target.value,
                                },
                              })
                            }
                          />
                          <datalist id={`ticket-label-suggestions-${language}`}>
                            {savedSuggestions
                              .filter((suggestion) => suggestion.language === language)
                              .map((suggestion) => (
                                <option key={`${suggestion.language}:${suggestion.label}`} value={suggestion.label} />
                              ))}
                          </datalist>
                        </label>
                      ))}
                      <NumberField
                        label={`Selling price (${currency})`}
                        value={ticket.price}
                        min={0}
                        max={10000}
                        step={0.01}
                        onChange={(price) => {
                          if (price !== undefined) patch({ price });
                        }}
                      />
                      <NumberField
                        label={`Original price (${currency})`}
                        value={ticket.original}
                        min={0}
                        max={10000}
                        step={0.01}
                        onChange={(original) => patch({ original })}
                      />
                      <label className="grid gap-1 text-sm sm:col-span-2">
                        Calculation method
                        <select
                          className={selectClass}
                          value={ticket.method}
                          onChange={(event) => {
                            const nextMethod = event.target
                              .value as PricingTicket["method"];
                            patch({
                              method: nextMethod,
                              ...(nextMethod === "supplement"
                                ? {
                                    category: undefined,
                                    restricted: undefined,
                                    minAge: undefined,
                                    maxAge: undefined,
                                  }
                                : {}),
                              minParticipants: undefined,
                              maxParticipants: undefined,
                              minQuantity: undefined,
                              maxQuantity: undefined,
                              included: undefined,
                              additionalPrice: undefined,
                              unitCapacity: undefined,
                              requiredBase: undefined,
                              exclusiveGroup: undefined,
                              seatsPerTraveler: undefined,
                            });
                          }}
                        >
                          {ticketMethods.map((method) => (
                            <option key={method} value={method}>
                              {methods[method]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {ticket.method === "supplement" && (
                      <label className="grid gap-1 text-sm">
                        Required base ticket
                        <select
                          className={selectClass}
                          value={ticket.requiredBase ?? ""}
                          onChange={(event) =>
                            patch({
                              requiredBase: event.target.value || undefined,
                            })
                          }
                        >
                          <option value="">Choose a base ticket</option>
                          {plan.tickets
                            .filter(({ method }) => method !== "supplement")
                            .map((base) => (
                              <option key={base.id} value={base.id}>
                                {base.labels[languages[0]] || "Unnamed ticket"}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    <details className="rounded-md bg-muted/50 p-3">
                      <summary className="cursor-pointer text-sm font-medium">
                        Advanced settings
                      </summary>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {ticket.method !== "supplement" && (
                          <>
                            <label className="grid gap-1 text-sm sm:col-span-2">
                              Ticket category
                              <select
                                className={selectClass}
                                value={category}
                                onChange={(event) => {
                                  const nextCategory = event.target
                                    .value as TicketCategory;
                                  if (nextCategory === "general") {
                                    patch({
                                      category: "general",
                                      restricted: false,
                                      minAge: undefined,
                                      maxAge: undefined,
                                    });
                                  } else {
                                    patch({
                                      category: nextCategory,
                                      restricted: ticket.restricted ?? true,
                                    });
                                  }
                                }}
                              >
                                {ticketCategories.map((option) => (
                                  <option key={option} value={option}>
                                    {categories[option]}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="flex items-center gap-2 text-sm sm:col-span-2">
                              <input
                                type="checkbox"
                                checked={ticket.restricted ?? false}
                                onChange={(event) =>
                                  patch({ restricted: event.target.checked })
                                }
                              />
                              Restricted fare (e.g. child, infant or concession)
                            </label>
                            {category === "general" && needsAge(ticket) && (
                              <div className="flex items-center justify-between gap-2 rounded border bg-background px-3 py-2 text-xs text-muted-foreground sm:col-span-2">
                                <span>
                                  Legacy age limit configured (
                                  {formatTicketAgeRange(
                                    ticket.minAge,
                                    ticket.maxAge,
                                    "en",
                                  )}
                                  ).
                                </span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    patch({
                                      minAge: undefined,
                                      maxAge: undefined,
                                    })
                                  }
                                >
                                  Clear
                                </Button>
                              </div>
                            )}
                            {allowAgeLimits && (
                              <>
                                <NumberField
                                  label="Minimum age"
                                  min={0}
                                  max={120}
                                  value={ticket.minAge}
                                  onChange={(minAge) => patch({ minAge })}
                                />
                                <NumberField
                                  label="Maximum age"
                                  min={0}
                                  max={120}
                                  value={ticket.maxAge}
                                  onChange={(maxAge) => patch({ maxAge })}
                                />
                              </>
                            )}
                            <NumberField
                              label="Minimum participants"
                              value={ticket.minParticipants}
                              onChange={(minParticipants) =>
                                patch({ minParticipants })
                              }
                            />
                            <NumberField
                              label="Maximum participants"
                              value={ticket.maxParticipants}
                              onChange={(maxParticipants) =>
                                patch({ maxParticipants })
                              }
                            />
                            <NumberField
                              label="Seats per traveler"
                              value={ticket.seatsPerTraveler}
                              min={0}
                              max={10}
                              onChange={(seatsPerTraveler) =>
                                patch({ seatsPerTraveler })
                              }
                            />
                          </>
                        )}
                        {ticket.method !== "group" && (
                          <>
                            <NumberField
                              label="Minimum quantity"
                              value={ticket.minQuantity}
                              onChange={(minQuantity) => patch({ minQuantity })}
                            />
                            <NumberField
                              label="Maximum quantity"
                              value={ticket.maxQuantity}
                              onChange={(maxQuantity) => patch({ maxQuantity })}
                            />
                          </>
                        )}
                        {ticket.method === "unit" && (
                          <NumberField
                            label="Travelers per unit"
                            value={ticket.unitCapacity}
                            onChange={(unitCapacity) => patch({ unitCapacity })}
                          />
                        )}
                        {ticket.method === "group" && (
                          <>
                            <NumberField
                              label="Included participants"
                              value={ticket.included}
                              onChange={(included) => patch({ included })}
                            />
                            <NumberField
                              label={`Additional participant price (${currency})`}
                              value={ticket.additionalPrice}
                              min={0}
                              max={10000}
                              step={0.01}
                              onChange={(additionalPrice) =>
                                patch({ additionalPrice })
                              }
                            />
                          </>
                        )}
                        {(ticket.method === "supplement" ||
                          plan.mode === "combine") && (
                          <label className="grid gap-1 text-sm">
                            Mutually exclusive set
                            <Input
                              maxLength={60}
                              value={ticket.exclusiveGroup ?? ""}
                              onChange={(event) =>
                                patch({
                                  exclusiveGroup:
                                    event.target.value || undefined,
                                })
                              }
                            />
                            <span className="text-xs text-muted-foreground">
                              {ticket.method === "supplement"
                                ? "Use the same set name for add-ons a traveler must choose between."
                                : "Use the same set name for tickets that cannot be booked together."}
                            </span>
                          </label>
                        )}
                      </div>
                    </details>
                  </article>
                );
              })}
              <Button
                type="button"
                variant="outline"
                onClick={() => addTicket()}
              >
                <Plus className="mr-1 size-4" /> Add ticket
              </Button>
            </div>
            <aside className="min-w-0 space-y-4 rounded-lg border bg-background p-4">
              <h4 className="font-semibold">Customer price preview</h4>
              {market === "enDe" && (
                <label className="grid gap-1 text-sm">
                  Preview language
                  <select
                    className={selectClass}
                    value={internationalLocale}
                    onChange={(event) =>
                      setInternationalLocale(event.target.value as "en" | "de")
                    }
                  >
                    <option value="en">English</option>
                    <option value="de">Deutsch</option>
                  </select>
                </label>
              )}
              {advertised ? (
                <AdvertisedTicketPrice price={advertised} locale={locale} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Star a bookable general-admission ticket to preview its
                  advertised price.
                </p>
              )}
              <h4 className="border-t pt-3 font-semibold">
                Booking calculator
              </h4>
              <DynamicBookingCalculator
                plan={plan}
                locale={locale}
                value={selection}
                onChange={setSelection}
              />
              <DynamicQuoteSummary quote={quote} locale={locale} />
            </aside>
          </div>
          {issues.length > 0 && (
            <details className="rounded-lg border p-3 text-sm">
              <summary className="cursor-pointer">
                Activation checks ({issues.length})
              </summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {issues.map((issue, index) => (
                  <li key={index}>{issue}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min = 1,
  max = 100,
  step = 1,
}: {
  label: string;
  value: number | undefined;
  onChange: (number: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <PricingNumberInput
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={onChange}
        onClear={() => onChange(undefined)}
      />
    </label>
  );
}

export function validateEditorPricing(
  value: DynamicPricing,
  activate: boolean,
) {
  const parsed = dynamicPricingSchema.safeParse(value);
  if (!parsed.success)
    return parsed.error.issues.map(
      ({ path, message }) => `${path.join(" / ")} — ${message}`,
    );
  return activate ? activationIssues(parsed.data) : [];
}

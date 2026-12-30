"use client";

import { useState } from "react";
import { PricingNumberInput } from "@/components/pricing-number-input";
import {
  bookingGuests,
  conflictingBaseTickets,
  reconcileBookingSelection,
} from "@/lib/dynamic-booking-selection";
import {
  automaticTicket,
  currencyForLocale,
  minimumParty,
  needsAge,
  ticketCapacity,
  type DynamicSelection,
  type MarketPricing,
  type PricingLocale,
  type PricingTicket,
  type quoteDynamic,
} from "@/lib/dynamic-pricing";
import { pricingLabels } from "@/lib/dynamic-pricing-labels";

const selectClass = "w-full rounded-md border bg-background p-2 text-sm";
type Line = DynamicSelection["lines"][number];

function initialLine(ticket: PricingTicket, participants?: number): Line {
  const quantity = participants
    ? ticket.method === "person"
      ? participants
      : 1
    : Math.max(
        ticket.minQuantity ?? 1,
        ticket.method === "person" ? (ticket.minParticipants ?? 1) : 1,
      );
  return {
    ticketId: ticket.id,
    quantity,
    travelers:
      ticket.method === "person"
        ? undefined
        : (participants ?? minimumParty(ticket, quantity)),
  };
}

export function DynamicBookingCalculator({
  plan,
  locale,
  value,
  onChange,
}: {
  plan: MarketPricing;
  locale: PricingLocale;
  value: DynamicSelection;
  onChange: (value: DynamicSelection) => void;
}) {
  const t = pricingLabels(locale);
  const money = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyForLocale(locale),
  });
  const base = plan.tickets.filter(({ method }) => method !== "supplement");
  const baseById = new Map(base.map((ticket) => [ticket.id, ticket]));
  const selected = value.lines.filter(({ ticketId }) => baseById.has(ticketId));
  const extras = value.lines.filter(({ ticketId }) => !baseById.has(ticketId));
  const automatic = plan.mode === "automatic";
  const alternative = plan.mode === "alternative";
  const selectedAuto =
    value.participants && automaticTicket(plan, value.participants);
  if (selectedAuto && !selected.length)
    selected.push(initialLine(selectedAuto, value.participants));
  const visible = automatic
    ? selectedAuto
      ? [selectedAuto]
      : []
    : alternative
      ? base.filter(({ id }) =>
          selected.some(({ ticketId }) => id === ticketId),
        )
      : base;
  const travelers = bookingGuests(selected);
  const conflicts = conflictingBaseTickets(plan, value);
  const [removed, setRemoved] = useState(0);

  function updateBase(lines: Line[], participants: number | undefined) {
    const result = reconcileBookingSelection(
      plan,
      { ...value, lines: [...selected, ...extras] },
      lines,
      participants,
    );
    setRemoved(result.removed);
    onChange(result.selection);
  }

  function changeParticipants(participants: number | undefined) {
    const ticket = participants && automaticTicket(plan, participants);
    updateBase(ticket ? [initialLine(ticket, participants)] : [], participants);
  }

  function changeBase(id: string, next?: Line) {
    const lines = selected.some(({ ticketId }) => ticketId === id)
      ? selected.flatMap((line) =>
          line.ticketId === id ? (next ? [next] : []) : [line],
        )
      : next
        ? [...selected, next]
        : selected;
    updateBase(lines, value.participants);
  }

  function changeExtra(ticket: PricingTicket, guest: number, checked: boolean) {
    setRemoved(0);
    const selectedGuests =
      extras.find(({ ticketId }) => ticketId === ticket.id)?.guests ?? [];
    const updated = extras.flatMap((line) => {
      if (line.ticketId === ticket.id) return [];
      const other = plan.tickets.find(({ id }) => id === line.ticketId);
      if (
        !checked ||
        !ticket.exclusiveGroup ||
        other?.exclusiveGroup !== ticket.exclusiveGroup
      )
        return [line];
      const guests = line.guests?.filter((index) => index !== guest) ?? [];
      return guests.length
        ? [{ ...line, guests, quantity: guests.length }]
        : [];
    });
    const guests = checked
      ? [...selectedGuests, guest]
      : selectedGuests.filter((index) => index !== guest);
    if (guests.length)
      updated.push({ ticketId: ticket.id, guests, quantity: guests.length });
    onChange({
      participants: value.participants,
      lines: [...selected, ...updated],
    });
  }

  return (
    <div className="space-y-3">
      {automatic && (
        <label className="grid gap-1 text-sm font-medium">
          {t.travelers}
          <PricingNumberInput
            min={1}
            max={100}
            enforceRange
            value={value.participants}
            onValueChange={changeParticipants}
            deferCommit={(next) =>
              next < (value.participants ?? 0) ||
              (extras.length > 0 &&
                automaticTicket(plan, next)?.id !==
                  (selectedAuto || undefined)?.id)
            }
            onClear={() => changeParticipants(undefined)}
          />
        </label>
      )}
      {alternative && (
        <label className="grid gap-1 text-sm font-medium">
          {t.program}
          <select
            className={selectClass}
            value={selected[0]?.ticketId ?? ""}
            onChange={(event) => {
              const ticket = baseById.get(event.target.value);
              updateBase(ticket ? [initialLine(ticket)] : [], undefined);
            }}
          >
            <option value="">{t.choose}</option>
            {base.map((ticket) => (
              <option key={ticket.id} value={ticket.id}>
                {ticket.labels[locale]}
              </option>
            ))}
          </select>
        </label>
      )}
      {visible.map((ticket) => {
        const line = selected.find(({ ticketId }) => ticketId === ticket.id);
        const quantity = line?.quantity ?? 0;
        const people = line?.travelers ?? quantity;
        const maxPeople = Math.min(
          ticketCapacity(ticket),
          ticket.method === "unit"
            ? quantity * (ticket.unitCapacity ?? 1)
            : 100,
        );
        const minPeople = minimumParty(ticket, quantity);
        return (
          <div key={ticket.id} className="space-y-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="font-semibold">{ticket.labels[locale]}</span>
              <span>
                {ticket.price
                  ? `${money.format(ticket.price)} / ${t[ticket.method]}`
                  : t.free}
              </span>
            </div>
            {(ticket.minParticipants !== undefined ||
              ticket.maxParticipants !== undefined) && (
              <p className="text-xs text-muted-foreground">
                {ticket.minParticipants ?? 1}–{ticketCapacity(ticket)} ·{" "}
                {t.travelers}
              </p>
            )}
            {ticket.method === "unit" && (
              <p className="text-xs text-muted-foreground">
                {t.capacity.replace(
                  "{count}",
                  String(ticket.unitCapacity ?? 1),
                )}
              </p>
            )}
            {ticket.method === "group" && ticket.included !== undefined && (
              <p className="text-xs text-muted-foreground">
                {t.included} · {ticket.included} {t.travelers}
                {ticket.additionalPrice !== undefined &&
                  ` · ${t.extra} ${money.format(ticket.additionalPrice)}`}
              </p>
            )}
            {!automatic && ticket.method === "group" && !alternative && (
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!line}
                  onChange={(event) =>
                    changeBase(
                      ticket.id,
                      event.target.checked ? initialLine(ticket) : undefined,
                    )
                  }
                />
                {ticket.labels[locale]}
              </label>
            )}
            {!automatic && ticket.method !== "group" && (
              <label className="grid gap-1 text-sm">
                {t.quantity} · {ticket.labels[locale]}
                {(ticket.minQuantity !== undefined ||
                  ticket.maxQuantity !== undefined) && (
                  <span className="text-xs text-muted-foreground">
                    {ticket.minQuantity ?? 1}–{ticket.maxQuantity ?? 100}
                  </span>
                )}
                <PricingNumberInput
                  min={alternative ? 1 : 0}
                  max={100}
                  enforceRange
                  value={quantity}
                  deferCommit={(next) => next < quantity}
                  onClear={
                    alternative ? undefined : () => changeBase(ticket.id)
                  }
                  onValueChange={(next) => {
                    const minimum = minimumParty(ticket, next);
                    const capacity = Math.min(
                      ticketCapacity(ticket),
                      next * (ticket.unitCapacity ?? 1),
                    );
                    changeBase(
                      ticket.id,
                      next
                        ? {
                            ticketId: ticket.id,
                            quantity: next,
                            travelers:
                              ticket.method === "unit"
                                ? Math.max(minimum, Math.min(people, capacity))
                                : undefined,
                          }
                        : undefined,
                    );
                  }}
                />
              </label>
            )}
            {line && !automatic && ticket.method !== "person" && (
              <label className="grid gap-1 text-sm">
                {t.travelers} · {ticket.labels[locale]}
                {minPeople <= maxPeople && (
                  <span className="text-xs text-muted-foreground">
                    {minPeople}–{maxPeople}
                  </span>
                )}
                <PricingNumberInput
                  min={1}
                  max={100}
                  enforceRange
                  value={people}
                  deferCommit={(next) => next < people}
                  onValueChange={(travelers) =>
                    changeBase(ticket.id, {
                      ...line,
                      ages: undefined,
                      travelers,
                    })
                  }
                />
              </label>
            )}
            {line && needsAge(ticket) && (
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="mb-1 text-sm">
                  {t.age} · {ticket.minAge ?? 0}–{ticket.maxAge ?? 120}{" "}
                  {t.years}
                </legend>
                {Array.from({ length: people }, (_, index) => {
                  const updateAge = (age: number) => {
                    const ages = Array.from(
                      { length: people },
                      (_, i) => line.ages?.[i] ?? -1,
                    );
                    ages[index] = age;
                    changeBase(ticket.id, { ...line, ages });
                  };
                  return (
                    <label key={index} className="grid gap-1 text-xs">
                      {t.age} · {ticket.labels[locale]} {index + 1}
                      <PricingNumberInput
                        min={0}
                        max={120}
                        enforceRange
                        value={
                          (line.ages?.[index] ?? -1) < 0
                            ? undefined
                            : line.ages?.[index]
                        }
                        deferCommit={() => true}
                        onValueChange={updateAge}
                        onClear={() => updateAge(-1)}
                      />
                    </label>
                  );
                })}
              </fieldset>
            )}
          </div>
        );
      })}
      {conflicts.length > 0 && (
        <p role="status" className="text-sm text-destructive">
          {t.incompatible} ·{" "}
          {conflicts.map((ticket) => ticket.labels[locale]).join(", ")}
        </p>
      )}
      {selected.some(({ ticketId }) => baseById.get(ticketId)?.restricted) &&
        !selected.some(({ ticketId }) => {
          const ticket = baseById.get(ticketId);
          return (
            ticket && !ticket.restricted && (ticket.seatsPerTraveler ?? 1) > 0
          );
        }) && (
          <p role="status" className="text-sm text-destructive">
            {t.companion}
          </p>
        )}
      {removed > 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          {t.extrasRemoved.replace("{count}", String(removed))}
        </p>
      )}
      {travelers.map(({ ticketId, key, age }, guest) => {
        const options = plan.tickets.filter(
          (ticket) =>
            ticket.method === "supplement" &&
            ticket.requiredBase === ticketId &&
            (!needsAge(ticket) ||
              (age !== undefined &&
                age >= (ticket.minAge ?? 0) &&
                age <= (ticket.maxAge ?? 120))),
        );
        if (!options.length) return null;
        return (
          <fieldset key={key} className="space-y-2 rounded-lg border p-3">
            <legend className="px-1 text-sm font-medium">
              {t.extras} · {t.guest} {guest + 1}
            </legend>
            {options.map((ticket) => (
              <label key={ticket.id} className="flex items-start gap-2 text-sm">
                <input
                  className="mt-1"
                  type="checkbox"
                  checked={extras.some(
                    (line) =>
                      line.ticketId === ticket.id &&
                      line.guests?.includes(guest),
                  )}
                  onChange={(event) =>
                    changeExtra(ticket, guest, event.target.checked)
                  }
                />
                {ticket.labels[locale]} · {money.format(ticket.price)}
              </label>
            ))}
          </fieldset>
        );
      })}
    </div>
  );
}

export function DynamicQuoteSummary({
  quote,
  locale,
  pickup,
}: {
  quote: ReturnType<typeof quoteDynamic>;
  locale: PricingLocale;
  pickup?: boolean;
}) {
  const t = pricingLabels(locale);
  const money = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyForLocale(locale),
  });
  return (
    <div className="space-y-2 rounded-lg border p-3 text-sm" aria-live="polite">
      {quote ? (
        <>
          {quote.items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap justify-between gap-x-3"
            >
              <span>
                {item.quantity} × {item.label}
                {item.guests && ` · ${t.guest} ${item.guests.join(", ")}`}
              </span>
              <span>{money.format(item.subtotalInCents / 100)}</span>
            </div>
          ))}
          <p>
            {t.travelers} {quote.people} · {t.seats} {quote.seats}
          </p>
          <div className="flex justify-between gap-3 border-t pt-2 font-semibold">
            <span>{pickup ? t.subtotal : t.total}</span>
            <span>
              {money.format(quote.totalPriceInCents / 100)} · {quote.currency}
            </span>
          </div>
        </>
      ) : (
        <p>{t.invalid}</p>
      )}
    </div>
  );
}

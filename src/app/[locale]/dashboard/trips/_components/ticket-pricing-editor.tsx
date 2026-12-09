"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TicketCategory, TicketPlan, TicketPricing } from "@/lib/ticket-pricing";

const languages = { ru: ["ru"], enDe: ["en", "de"] } as const;

export function TicketPricingEditor({ value, onChange, privateOrVip, adultPrice, englishAdultPrice }: {
  value: TicketPricing | null | undefined;
  onChange: (value: TicketPricing | null) => void;
  privateOrVip: boolean;
  adultPrice: number;
  englishAdultPrice?: number;
}) {
  const [tab, setTab] = useState<"ru" | "enDe">("ru");
  const plan = value?.[tab];
  const update = (plan: TicketPlan | undefined) => {
    const next = { ...value, [tab]: plan };
    onChange(next.ru || next.enDe || next.package ? next : null);
  };
  const updateCategory = (index: number, category: TicketCategory) => {
    if (!plan) return;
    update({ ...plan, categories: plan.categories.map((item, i) => i === index ? category : item) });
  };

  const group = value?.package;
  const updatePackage = (settings: TicketPricing["package"]) => {
    const next = { ...value, package: settings };
    onChange(next.ru || next.enDe || next.package ? next : null);
  };

  return (
    <section className="space-y-4 rounded-lg border p-4">
      <h3 className="font-semibold">Ticket pricing</h3>
      {(privateOrVip || group) && (
        <fieldset className="space-y-3 rounded-md border p-3">
          <legend className="px-1 font-medium">Private &amp; VIP pricing mode</legend>
          <label className="grid gap-1">Calculation
            <select className="rounded border bg-background p-2" value={group ? "package" : "tiered"}
              onChange={(event) => updatePackage(event.target.value === "package"
                ? { included: 1, capacity: 10, extraUsd: 0, extraEur: 0 } : undefined)}>
              <option value="tiered">Existing pricing (including tiered)</option>
              <option value="package">Package Pricing</option>
            </select>
          </label>
          {group && (
            <>
              <p className="text-sm text-muted-foreground">
                The package uses the existing base-price fields above. USD {adultPrice || "—"} · EUR {englishAdultPrice ?? "—"}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ["included", "Participants included", 1, 1, 50],
                  ["capacity", "Maximum participant capacity", 1, 1, 50],
                  ["extraUsd", "Additional participant (USD)", 0.01, 0.01, 10_000],
                  ["extraEur", "Additional participant (EUR)", 0.01, 0.01, 10_000],
                ] as const).map(([key, label, min, step, max]) => (
                  <label key={key} className="grid gap-1">{label}
                    <Input type="number" min={min} step={step} max={max} value={group[key]}
                      onChange={(event) => updatePackage({ ...group, [key]: Number(event.target.value) })} />
                  </label>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">
                In a ticket plan, the By group size category uses the package. Fixed and free tickets retain their prices.
              </p>
            </>
          )}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-2" aria-label="Pricing language">
        <Button type="button" variant={tab === "ru" ? "default" : "outline"} aria-pressed={tab === "ru"} onClick={() => setTab("ru")}>Русский</Button>
        <Button type="button" variant={tab === "enDe" ? "default" : "outline"} aria-pressed={tab === "enDe"} onClick={() => setTab("enDe")}>English / Deutsch</Button>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={!!plan} onChange={(event) => update(event.target.checked ? { currency: tab === "ru" ? "USD" : "EUR", capacity: 10, categories: [] } : undefined)} />
        Use ticket categories for this language
      </label>
      {!plan && <p className="text-sm text-muted-foreground">Uses the existing trip price and party pricing.</p>}
      {plan && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1">Currency
              <select className="rounded border bg-background p-2" value={plan.currency} onChange={(event) => update({ ...plan, currency: event.target.value === "EUR" ? "EUR" : "USD" })}>
                <option>USD</option><option>EUR</option>
              </select>
            </label>
            <label className="grid gap-1">Maximum counted travelers
              <Input type="number" min={1} max={50} value={plan.capacity} onChange={(event) => update({ ...plan, capacity: Number(event.target.value) })} />
            </label>
          </div>
          {plan.categories.map((category, i) => (
            <fieldset key={category.id} className="grid gap-3 rounded-md border p-3">
              <legend className="px-1 font-medium">Ticket category {i + 1}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {languages[tab].map((language) => (
                  <label key={language} className="grid gap-1">Category name ({language.toUpperCase()})
                    <Input value={category.labels[language] ?? ""} onChange={(event) => updateCategory(i, { ...category, labels: { ...category.labels, [language]: event.target.value } })} />
                  </label>
                ))}
                <label className="grid gap-1">Minimum age
                  <Input type="number" min={0} max={120} value={category.minAge} onChange={(event) => updateCategory(i, { ...category, minAge: Number(event.target.value) })} />
                </label>
                <label className="grid gap-1">Maximum age
                  <Input type="number" min={0} max={120} placeholder="No upper limit" value={category.maxAge ?? ""} onChange={(event) => updateCategory(i, { ...category, maxAge: event.target.value === "" ? null : Number(event.target.value) })} />
                </label>
              </div>
              <label className="flex gap-2"><input type="checkbox" checked={category.countsForPricing} onChange={(event) => updateCategory(i, { ...category, countsForPricing: event.target.checked })} />Counts toward group size for pricing</label>
              <label className="flex gap-2"><input type="checkbox" checked={category.countsForCapacity} onChange={(event) => updateCategory(i, { ...category, countsForCapacity: event.target.checked })} />Counts toward the booking limit</label>
              <label className="grid gap-1">Price per person
                <select className="rounded border bg-background p-2" value={category.rate.kind} onChange={(event) => {
                  const kind = event.target.value;
                  updateCategory(i, { ...category, rate: kind === "free" ? { kind } : kind === "tiered" ? { kind, prices: [0] } : { kind: "fixed", price: 0 } });
                }}>
                  <option value="fixed">Fixed</option><option value="free">Free</option><option value="tiered">By group size</option>
                </select>
              </label>
              {category.rate.kind === "fixed" && (
                <label className="grid gap-1">Price ({plan.currency})
                  <Input type="number" min={0.01} step={0.01} value={category.rate.price} onChange={(event) => updateCategory(i, { ...category, rate: { kind: "fixed", price: Number(event.target.value) } })} />
                </label>
              )}
              {category.rate.kind === "tiered" && (() => {
                const prices = category.rate.prices;
                return (
                  <div className="grid gap-2">
                    {prices.map((price, tier) => (
                      <label className="grid gap-1" key={tier}>
                        {tier + 1} {tier === 0 ? "person" : "people"} · {plan.currency} per person
                        <Input type="number" min={0.01} step={0.01} value={price} onChange={(event) => updateCategory(i, { ...category, rate: { kind: "tiered", prices: prices.map((amount, j) => j === tier ? Number(event.target.value) : amount) } })} />
                        <span className="text-sm text-muted-foreground">{new Intl.NumberFormat("en", { style: "currency", currency: plan.currency }).format(price * (tier + 1))} if everyone uses this category</span>
                      </label>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" disabled={prices.length >= 50} onClick={() => updateCategory(i, { ...category, rate: { kind: "tiered", prices: [...prices, 0] } })}>Add next group size</Button>
                      <Button type="button" variant="ghost" disabled={prices.length <= 1} onClick={() => updateCategory(i, { ...category, rate: { kind: "tiered", prices: prices.slice(0, -1) } })}>Remove last tier</Button>
                    </div>
                  </div>
                );
              })()}
              <Button type="button" variant="ghost" className="justify-self-start" onClick={() => update({ ...plan, categories: plan.categories.filter((_, index) => index !== i) })}>Remove category</Button>
            </fieldset>
          ))}
          <Button type="button" variant="outline" disabled={plan.categories.length >= 12} onClick={() => update({ ...plan, categories: [...plan.categories, { id: crypto.randomUUID(), labels: tab === "enDe" ? { en: "Participant", de: "Teilnehmer" } : {}, minAge: 0, maxAge: null, countsForPricing: true, countsForCapacity: true, rate: { kind: "fixed", price: 0 } }] })}>Add ticket category</Button>
        </>
      )}
    </section>
  );
}

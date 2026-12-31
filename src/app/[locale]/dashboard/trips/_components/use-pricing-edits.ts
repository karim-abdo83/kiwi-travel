"use client";

import { useEffect, useState } from "react";
import type { DynamicPricing } from "@/lib/dynamic-pricing";

export function usePricingEdits(
  id: number | undefined,
  initial: DynamicPricing,
) {
  const key = `karim-tour:pricing-edits:${id ?? "new"}`;
  const [saved, setSaved] = useState(initial);
  const [pricing, setPricing] = useState(initial);
  const [recovered, setRecovered] = useState(false);
  const dirty = JSON.stringify(pricing) !== JSON.stringify(saved);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(key);
      if (!stored) return;
      const draft = JSON.parse(stored) as Partial<DynamicPricing> | null;
      // Session drafts are editable, so incomplete or out-of-range prices must survive navigation.
      if (
        typeof draft?.quoteOnly === "boolean" &&
        Array.isArray(draft.ru?.tickets) &&
        Array.isArray(draft.enDe?.tickets) &&
        JSON.stringify(draft) !== JSON.stringify(initial)
      ) {
        setPricing(draft as DynamicPricing);
        setRecovered(true);
      }
    } catch {
      // The navigation warning also works when session storage is unavailable.
    }
    // The editor mounts with one trip and one saved pricing baseline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  function store(value: DynamicPricing | undefined) {
    try {
      if (value) sessionStorage.setItem(key, JSON.stringify(value));
      else sessionStorage.removeItem(key);
    } catch {
      /* The unsaved-changes guard still applies. */
    }
  }

  function edit(value: DynamicPricing) {
    setPricing(value);
    store(JSON.stringify(value) === JSON.stringify(saved) ? undefined : value);
  }

  function commit(value = pricing) {
    setSaved(value);
    setPricing(value);
    setRecovered(false);
    store(undefined);
  }

  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function beforeLink(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.download ||
        (link.target && link.target !== "_self")
      )
        return;
      const target = new URL(link.href);
      if (
        target.pathname === location.pathname &&
        target.search === location.search &&
        target.origin === location.origin
      )
        return;
      if (window.confirm("You have unsaved pricing edits. Leave the editor?"))
        return;
      event.preventDefault();
      event.stopPropagation();
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", beforeLink, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", beforeLink, true);
    };
  }, [dirty]);

  return {
    pricing,
    dirty,
    recovered,
    edit,
    commit,
    discard: () => commit(saved),
  };
}

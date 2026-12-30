"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const PROPERTY_ID = "6b329f14f20dce43c3271f28";
const WIDGETS = {
  ru: "1kauvu5hr",
  en: "1kaurqqqm",
  de: "1kb3gqcjk",
  tr: "1kaurqqqm",
} as const;
type Locale = keyof typeof WIDGETS;

declare global {
  interface Window {
    Tawk_API?: Record<string, any>;
    dataLayer?: Record<string, unknown>[];
    ym?: (...args: unknown[]) => void;
  }
}

function enabled() {
  return process.env.NEXT_PUBLIC_TAWK_ENABLED === "true";
}

function track(name: string, locale: Locale) {
  const page = `${window.location.pathname}${window.location.search}`.slice(0, 2000);
  const landing = window.localStorage.getItem("karim_attribution_v3");
  let attribution: Record<string, unknown> = {};
  try {
    const parsed = landing ? JSON.parse(landing) : null;
    attribution = parsed?.firstTouch ?? {};
  } catch {
    attribution = {};
  }
  const event = {
    event: name,
    website_locale: locale,
    current_page: page,
    landing_page: attribution.landingPage ?? page,
    utm_source: attribution.utmSource ?? undefined,
    utm_medium: attribution.utmMedium ?? undefined,
    utm_campaign: attribution.utmCampaign ?? undefined,
    utm_content: attribution.utmContent ?? undefined,
    utm_term: attribution.utmTerm ?? undefined,
    gclid: attribution.gclid ?? undefined,
    gbraid: attribution.gbraid ?? undefined,
    wbraid: attribution.wbraid ?? undefined,
    yclid: attribution.yclid ?? undefined,
  };
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(event);
  window.ym?.(102714145, "reachGoal", name, event);
}

export function TawkLiveChat({ locale }: { locale: string }) {
  const pathname = usePathname();
  const normalized = (locale in WIDGETS ? locale : "en") as Locale;
  const target = WIDGETS[normalized];
  const activeWidget = useRef(target);
  const initialWidget = useRef(target);
  const desiredWidget = useRef(target);
  const switching = useRef(false);
  const latestLocale = useRef(normalized);
  const sequence = useRef(0);
  const started = useRef(false);
  latestLocale.current = normalized;

  useEffect(() => {
    if (!enabled() || /\/dashboard(?:\/|$)/.test(pathname)) return;
    const api = (window.Tawk_API = window.Tawk_API || {});
    if (!started.current) {
      started.current = true;
      api.onChatMaximized = () => track("live_chat_open", latestLocale.current);
      api.onChatStarted = () => track("live_chat_started", latestLocale.current);
      api.onOfflineSubmit = () => track("live_chat_offline_submit", latestLocale.current);
    }
  }, [pathname]);

  useEffect(() => {
    desiredWidget.current = target;
    if (!enabled() || /\/dashboard(?:\/|$)/.test(pathname) || activeWidget.current === target || switching.current) return;
    const api = window.Tawk_API;
    if (typeof api?.switchWidget !== "function") return;
    const switchToDesired = () => {
      if (switching.current || activeWidget.current === desiredWidget.current) return;
      switching.current = true;
      const requestedWidget = desiredWidget.current;
      const request = ++sequence.current;
      api.switchWidget({ propertyId: PROPERTY_ID, widgetId: requestedWidget }, (error: unknown) => {
        if (request !== sequence.current) return;
        switching.current = false;
        if (error) {
          api.hideWidget?.();
          return;
        }
        activeWidget.current = requestedWidget;
        if (desiredWidget.current !== requestedWidget) switchToDesired();
      });
    };
    switchToDesired();
  }, [pathname, target]);

  if (!enabled() || /\/dashboard(?:\/|$)/.test(pathname)) return null;
  return (
    <Script
      id="karim-tour-tawk"
      src={`https://embed.tawk.to/${PROPERTY_ID}/${WIDGETS[normalized]}`}
      strategy="lazyOnload"
      onReady={() => {
        activeWidget.current = initialWidget.current;
        desiredWidget.current = WIDGETS[latestLocale.current];
        if (activeWidget.current !== desiredWidget.current) {
          window.Tawk_API?.switchWidget?.(
            { propertyId: PROPERTY_ID, widgetId: desiredWidget.current },
            (error: unknown) => {
              if (error) window.Tawk_API?.hideWidget?.();
              else activeWidget.current = desiredWidget.current;
            },
          );
        }
      }}
      onError={() => { started.current = false; }}
    />
  );
}

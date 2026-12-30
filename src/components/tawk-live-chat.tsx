"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const PROPERTY_ID = "6b329f14f20dce43c3271f28";
const WIDGETS = {
  ru: "1kauvu5hr",
  en: "1kaurqqqm",
  de: "1kb3gqcjk",
  tr: "1kaurqqqm",
} as const;
type Locale = keyof typeof WIDGETS;
type WidgetId = (typeof WIDGETS)[Locale];

interface TawkSingletonState {
  initialWidgetId: WidgetId | null;
  activeWidgetId: WidgetId | null;
  desiredWidgetId: WidgetId;
  latestLocale: Locale;
  isDashboard: boolean;
  loaded: boolean;
  switching: boolean;
  hiddenByDashboard: boolean;
  hiddenByError: boolean;
  sequence: number;
}

declare global {
  interface Window {
    Tawk_API?: Record<string, any>;
    Tawk_LoadStart?: Date;
    dataLayer?: Record<string, unknown>[];
    ym?: (...args: unknown[]) => void;
    __karimTawkState?: TawkSingletonState;
  }
}

function enabled() {
  return process.env.NEXT_PUBLIC_TAWK_ENABLED === "true";
}

function isDashboardPath(pathname: string | null) {
  return Boolean(pathname && /\/dashboard(?:\/|$)/.test(pathname));
}

function getState(locale: Locale, widgetId: WidgetId, dashboard: boolean): TawkSingletonState {
  if (!window.__karimTawkState) {
    window.__karimTawkState = {
      initialWidgetId: null,
      activeWidgetId: null,
      desiredWidgetId: widgetId,
      latestLocale: locale,
      isDashboard: dashboard,
      loaded: false,
      switching: false,
      hiddenByDashboard: false,
      hiddenByError: false,
      sequence: 0,
    };
  }
  return window.__karimTawkState;
}

function track(name: string, locale: Locale) {
  const page = `${window.location.pathname}${window.location.search}`.slice(0, 2000);
  let attribution: Record<string, unknown> = {};
  try {
    const landing =
      window.localStorage.getItem("karim_attribution_v3") ??
      window.localStorage.getItem("karim_attribution_v2");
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

function attachCallbacks(state: TawkSingletonState) {
  const api = (window.Tawk_API = window.Tawk_API || {});
  api.customStyle = {
    zIndex: 40,
    visibility: {
      desktop: {
        position: "br",
        xOffset: 20,
        yOffset: 20,
      },
      mobile: {
        position: "br",
        xOffset: 16,
        yOffset: 16,
      },
    },
  };
  api.onChatMaximized = () => track("live_chat_open", state.latestLocale);
  api.onChatStarted = () => track("live_chat_started", state.latestLocale);
  api.onOfflineSubmit = () => track("live_chat_offline_submit", state.latestLocale);
  api.onLoad = () => {
    state.loaded = true;
    if (!state.activeWidgetId && state.initialWidgetId) {
      state.activeWidgetId = state.initialWidgetId;
    }
    syncWidget(state);
  };
}

function syncWidget(state: TawkSingletonState) {
  const api = window.Tawk_API;
  if (!api || !state.loaded) return;

  if (state.isDashboard) {
    state.hiddenByDashboard = true;
    api.hideWidget?.();
    return;
  }

  if (state.activeWidgetId === state.desiredWidgetId) {
    if (state.hiddenByDashboard && !state.hiddenByError) {
      state.hiddenByDashboard = false;
      api.showWidget?.();
    }
    return;
  }

  if (state.switching || typeof api.switchWidget !== "function") return;

  const requestedWidget = state.desiredWidgetId;
  const request = ++state.sequence;
  state.switching = true;
  state.hiddenByError = false;

  api.switchWidget(
    { propertyId: PROPERTY_ID, widgetId: requestedWidget },
    (error: unknown) => {
      if (request !== state.sequence) return;
      state.switching = false;
      if (error) {
        state.hiddenByError = true;
        api.hideWidget?.();
        return;
      }
      state.activeWidgetId = requestedWidget;
      attachCallbacks(state);
      if (state.isDashboard) {
        state.hiddenByDashboard = true;
        api.hideWidget?.();
        return;
      }
      if (state.desiredWidgetId !== requestedWidget) {
        syncWidget(state);
      } else if (state.hiddenByDashboard) {
        state.hiddenByDashboard = false;
        api.showWidget?.();
      }
    },
  );
}

export function TawkLiveChat({ locale }: { locale: string }) {
  const pathname = usePathname();
  const normalized = (locale in WIDGETS ? locale : "en") as Locale;
  const target = WIDGETS[normalized];
  const dashboard = isDashboardPath(pathname);
  const [scriptWidgetId, setScriptWidgetId] = useState<WidgetId | null>(null);

  useEffect(() => {
    if (!enabled()) return;
    const state = getState(normalized, target, dashboard);
    state.latestLocale = normalized;
    state.desiredWidgetId = target;
    state.isDashboard = dashboard;

    attachCallbacks(state);

    if (dashboard) {
      state.hiddenByDashboard = true;
      window.Tawk_API?.hideWidget?.();
      return;
    }

    if (!state.initialWidgetId) {
      state.initialWidgetId = target;
      state.activeWidgetId = target;
    }
    setScriptWidgetId(state.initialWidgetId);

    if (typeof window.Tawk_API?.switchWidget === "function" && !state.loaded) {
      state.loaded = true;
    }
    syncWidget(state);
  }, [dashboard, normalized, target]);

  if (!enabled() || dashboard || !scriptWidgetId) return null;

  return (
    <Script
      id="karim-tour-tawk"
      src={`https://embed.tawk.to/${PROPERTY_ID}/${scriptWidgetId}`}
      strategy="lazyOnload"
      onError={() => {
        if (window.__karimTawkState) {
          window.__karimTawkState.loaded = false;
          window.__karimTawkState.switching = false;
        }
      }}
    />
  );
}

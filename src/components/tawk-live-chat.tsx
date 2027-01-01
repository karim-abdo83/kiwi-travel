"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const PROPERTY_ID = "6b329f14f20dce43c3271f28";
const SCRIPT_ID = "karim-tour-tawk";
const ACTIVE_CHAT_STORAGE_KEY = "karim_tawk_active_chat_widget";
const PRODUCTION_HOSTS = new Set(["karimtor.com", "www.karimtor.com"]);

const WIDGETS = {
  ru: "1kauvu5hr",
  en: "1kaurqqqm",
  de: "1kb3gqcjk",
  tr: "1kaurqqqm",
} as const;

type Locale = keyof typeof WIDGETS;
type WidgetId = (typeof WIDGETS)[Locale];

export const TAWK_CTA_LABELS: Record<Locale, string> = {
  en: "Chat now",
  ru: "Напишите нам",
  de: "Jetzt chatten",
  tr: "Sohbet başlat",
};

const VALID_WIDGET_IDS = new Set<string>(Object.values(WIDGETS));

interface TawkSingletonState {
  initialWidgetId: WidgetId | null;
  activeWidgetId: WidgetId | null;
  desiredWidgetId: WidgetId;
  latestLocale: Locale;
  isDashboard: boolean;
  previewForceShow: boolean;
  previewRevealedForWidget: WidgetId | null;
  scriptInjected: boolean;
  callbacksAttached: boolean;
  loaded: boolean;
  switching: boolean;
  chatMaximized: boolean;
  chatOngoing: boolean;
  hiddenByDashboard: boolean;
  widgetHidden: boolean;
  sequence: number;
  listeners: Set<() => void>;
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

function isProductionHost() {
  try {
    return PRODUCTION_HOSTS.has(window.location.hostname.toLowerCase());
  } catch {
    return true;
  }
}

function readStoredActiveChatWidget(): WidgetId | null {
  try {
    const value = window.sessionStorage.getItem(ACTIVE_CHAT_STORAGE_KEY);
    return value && VALID_WIDGET_IDS.has(value) ? (value as WidgetId) : null;
  } catch {
    return null;
  }
}

function writeStoredActiveChatWidget(widgetId: WidgetId | null) {
  try {
    if (widgetId) {
      window.sessionStorage.setItem(ACTIVE_CHAT_STORAGE_KEY, widgetId);
    } else {
      window.sessionStorage.removeItem(ACTIVE_CHAT_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage environments.
  }
}

function notifyListeners(state: TawkSingletonState) {
  state.listeners.forEach((listener) => listener());
}

function getState(
  locale: Locale,
  widgetId: WidgetId,
  dashboard: boolean,
  previewForceShow: boolean,
): TawkSingletonState {
  if (!window.__karimTawkState) {
    window.__karimTawkState = {
      initialWidgetId: null,
      activeWidgetId: null,
      desiredWidgetId: widgetId,
      latestLocale: locale,
      isDashboard: dashboard,
      previewForceShow: previewForceShow && !isProductionHost(),
      previewRevealedForWidget: null,
      scriptInjected: false,
      callbacksAttached: false,
      loaded: false,
      switching: false,
      chatMaximized: false,
      chatOngoing: false,
      hiddenByDashboard: false,
      widgetHidden: false,
      sequence: 0,
      listeners: new Set(),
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

function isChatBusy(state: TawkSingletonState, api: Record<string, any>) {
  const ongoing =
    typeof api.isChatOngoing === "function" ? Boolean(api.isChatOngoing()) : state.chatOngoing;
  const maximized =
    typeof api.isChatMaximized === "function" ? Boolean(api.isChatMaximized()) : state.chatMaximized;
  return ongoing || maximized || state.chatOngoing || state.chatMaximized;
}

function syncWidgetHiddenState(state: TawkSingletonState, api: Record<string, any>) {
  if (typeof api.isWidgetHidden === "function") {
    state.widgetHidden = Boolean(api.isWidgetHidden());
  }
}

function configureTawkApi(state: TawkSingletonState, includeCustomStyle: boolean) {
  const api = (window.Tawk_API = window.Tawk_API || {});
  if (includeCustomStyle) {
    api.customStyle = {
      zIndex: 40,
      visibility: {
        desktop: {
          position: "br",
          xOffset: 20,
          yOffset: 42,
        },
        mobile: {
          position: "br",
          xOffset: 16,
          yOffset: 38,
        },
      },
    };
  }
  api.onChatMaximized = () => {
    state.chatMaximized = true;
    notifyListeners(state);
    track("live_chat_open", state.latestLocale);
  };
  api.onChatMinimized = () => {
    state.chatMaximized = false;
    syncWidgetHiddenState(state, api);
    notifyListeners(state);
    syncWidget(state);
  };
  api.onChatHidden = () => {
    state.widgetHidden = true;
    notifyListeners(state);
  };
  api.onChatStarted = () => {
    state.chatOngoing = true;
    if (state.activeWidgetId) {
      writeStoredActiveChatWidget(state.activeWidgetId);
    }
    notifyListeners(state);
    track("live_chat_started", state.latestLocale);
  };
  api.onChatEnded = () => {
    state.chatOngoing = false;
    writeStoredActiveChatWidget(null);
    notifyListeners(state);
    syncWidget(state);
  };
  api.onOfflineSubmit = () => {
    track("live_chat_offline_submit", state.latestLocale);
  };
  api.onLoad = () => {
    state.loaded = true;
    state.previewRevealedForWidget = null;
    if (!state.activeWidgetId && state.initialWidgetId) {
      state.activeWidgetId = state.initialWidgetId;
    }
    if (typeof api.isChatOngoing === "function") {
      state.chatOngoing = Boolean(api.isChatOngoing());
      if (!state.chatOngoing) {
        writeStoredActiveChatWidget(null);
      }
    }
    if (typeof api.isChatMaximized === "function") {
      state.chatMaximized = Boolean(api.isChatMaximized());
    }
    syncWidgetHiddenState(state, api);
    notifyListeners(state);
    syncWidget(state);
  };
  state.callbacksAttached = true;
}

function revealForPreviewIfNeeded(state: TawkSingletonState, api: Record<string, any>) {
  if (
    state.previewForceShow &&
    !isProductionHost() &&
    !state.isDashboard &&
    state.activeWidgetId &&
    state.previewRevealedForWidget !== state.activeWidgetId
  ) {
    state.previewRevealedForWidget = state.activeWidgetId;
    state.widgetHidden = false;
    api.showWidget?.();
    notifyListeners(state);
  }
}

function syncWidget(state: TawkSingletonState) {
  const api = window.Tawk_API;
  if (!api || !state.loaded) return;

  if (state.isDashboard) {
    if (!state.hiddenByDashboard) {
      state.hiddenByDashboard = true;
      api.hideWidget?.();
      notifyListeners(state);
    }
    return;
  }

  if (state.hiddenByDashboard) {
    state.hiddenByDashboard = false;
    state.widgetHidden = false;
    api.showWidget?.();
    notifyListeners(state);
  }

  if (state.activeWidgetId === state.desiredWidgetId) {
    revealForPreviewIfNeeded(state, api);
    return;
  }

  // Defer widget switching while chat is open or ongoing to preserve conversation continuity.
  if (isChatBusy(state, api)) {
    revealForPreviewIfNeeded(state, api);
    return;
  }

  if (state.switching || typeof api.switchWidget !== "function") return;

  const requestedWidget = state.desiredWidgetId;
  const request = ++state.sequence;
  state.switching = true;
  notifyListeners(state);

  api.switchWidget(
    { propertyId: PROPERTY_ID, widgetId: requestedWidget },
    (error: unknown) => {
      if (request !== state.sequence) return;
      state.switching = false;
      if (error) {
        // Keep the current working widget visible rather than hiding the launcher permanently.
        revealForPreviewIfNeeded(state, api);
        notifyListeners(state);
        return;
      }
      state.activeWidgetId = requestedWidget;
      state.previewRevealedForWidget = null;
      configureTawkApi(state, false);
      if (state.isDashboard) {
        state.hiddenByDashboard = true;
        api.hideWidget?.();
        notifyListeners(state);
        return;
      }
      syncWidgetHiddenState(state, api);
      notifyListeners(state);
      if (state.desiredWidgetId !== requestedWidget && !isChatBusy(state, api)) {
        syncWidget(state);
      } else {
        revealForPreviewIfNeeded(state, api);
      }
    },
  );
}

function injectTawkScriptOnce(state: TawkSingletonState, widgetId: WidgetId) {
  if (
    state.scriptInjected ||
    document.getElementById(SCRIPT_ID) ||
    document.querySelector('script[src*="embed.tawk.to"]')
  ) {
    state.scriptInjected = true;
    return;
  }

  state.scriptInjected = true;
  state.initialWidgetId = widgetId;
  state.activeWidgetId = widgetId;
  window.Tawk_LoadStart = window.Tawk_LoadStart ?? new Date();

  if (!state.callbacksAttached) {
    configureTawkApi(state, true);
  }

  const appendScript = () => {
    if (
      document.getElementById(SCRIPT_ID) ||
      document.querySelector('script[src*="embed.tawk.to"]')
    ) {
      return;
    }
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.async = true;
    script.src = `https://embed.tawk.to/${PROPERTY_ID}/${widgetId}`;
    script.charset = "UTF-8";
    script.setAttribute("crossorigin", "anonymous");
    script.onerror = () => {
      state.scriptInjected = false;
      state.loaded = false;
      state.switching = false;
      notifyListeners(state);
      script.remove();
    };
    document.head.appendChild(script);
  };

  if (document.readyState === "complete") {
    window.setTimeout(appendScript, 0);
  } else {
    window.addEventListener("load", appendScript, { once: true });
  }
}

export function TawkLiveChat({
  locale,
  previewForceShow = false,
}: {
  locale: string;
  previewForceShow?: boolean;
}) {
  const pathname = usePathname();
  const normalized = (locale in WIDGETS ? locale : "en") as Locale;
  const target = WIDGETS[normalized];
  const dashboard = isDashboardPath(pathname);
  const [showLabel, setShowLabel] = useState(false);

  useEffect(() => {
    if (!enabled()) {
      setShowLabel(false);
      return;
    }
    const state = getState(normalized, target, dashboard, previewForceShow);
    state.latestLocale = normalized;
    state.desiredWidgetId = target;
    state.isDashboard = dashboard;
    state.previewForceShow = previewForceShow && !isProductionHost();

    const syncLabelVisibility = () => {
      setShowLabel(
        state.loaded &&
          !state.isDashboard &&
          !state.hiddenByDashboard &&
          !state.widgetHidden &&
          !state.chatMaximized &&
          !state.switching,
      );
    };

    state.listeners.add(syncLabelVisibility);

    if (dashboard) {
      if (state.loaded && !state.hiddenByDashboard) {
        state.hiddenByDashboard = true;
        window.Tawk_API?.hideWidget?.();
      }
      syncLabelVisibility();
      return () => {
        state.listeners.delete(syncLabelVisibility);
      };
    }

    if (!state.scriptInjected) {
      const bootWidget = readStoredActiveChatWidget() ?? target;
      injectTawkScriptOnce(state, bootWidget);
      syncLabelVisibility();
      return () => {
        state.listeners.delete(syncLabelVisibility);
      };
    }

    if (state.loaded) {
      syncWidget(state);
    }
    syncLabelVisibility();
    return () => {
      state.listeners.delete(syncLabelVisibility);
    };
  }, [dashboard, normalized, previewForceShow, target]);

  if (!showLabel || dashboard) return null;

  const ctaLabel = TAWK_CTA_LABELS[normalized];

  return (
    <button
      type="button"
      onClick={() => {
        window.Tawk_API?.maximize?.();
      }}
      aria-label={ctaLabel}
      data-tawk-cta-label
      className="fixed bottom-2 right-3 z-40 rounded-full border border-slate-200/90 bg-white/95 px-2.5 py-1 text-[11px] font-medium leading-none tracking-tight text-slate-800 shadow-sm backdrop-blur-sm hover:border-orange-300 hover:bg-orange-50/95 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:bottom-3 sm:right-4"
    >
      {ctaLabel}
    </button>
  );
}

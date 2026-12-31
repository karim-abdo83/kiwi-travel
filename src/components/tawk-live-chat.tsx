"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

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

function isChatBusy(state: TawkSingletonState, api: Record<string, any>) {
  const ongoing =
    typeof api.isChatOngoing === "function" ? Boolean(api.isChatOngoing()) : state.chatOngoing;
  const maximized =
    typeof api.isChatMaximized === "function" ? Boolean(api.isChatMaximized()) : state.chatMaximized;
  return ongoing || maximized || state.chatOngoing || state.chatMaximized;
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
          yOffset: 20,
        },
        mobile: {
          position: "br",
          xOffset: 16,
          yOffset: 16,
        },
      },
    };
  }
  api.onChatMaximized = () => {
    state.chatMaximized = true;
    track("live_chat_open", state.latestLocale);
  };
  api.onChatMinimized = () => {
    state.chatMaximized = false;
    syncWidget(state);
  };
  api.onChatStarted = () => {
    state.chatOngoing = true;
    if (state.activeWidgetId) {
      writeStoredActiveChatWidget(state.activeWidgetId);
    }
    track("live_chat_started", state.latestLocale);
  };
  api.onChatEnded = () => {
    state.chatOngoing = false;
    writeStoredActiveChatWidget(null);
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
    api.showWidget?.();
  }
}

function syncWidget(state: TawkSingletonState) {
  const api = window.Tawk_API;
  if (!api || !state.loaded) return;

  if (state.isDashboard) {
    if (!state.hiddenByDashboard) {
      state.hiddenByDashboard = true;
      api.hideWidget?.();
    }
    return;
  }

  if (state.hiddenByDashboard) {
    state.hiddenByDashboard = false;
    api.showWidget?.();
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

  api.switchWidget(
    { propertyId: PROPERTY_ID, widgetId: requestedWidget },
    (error: unknown) => {
      if (request !== state.sequence) return;
      state.switching = false;
      if (error) {
        // Keep the current working widget visible rather than hiding the launcher permanently.
        revealForPreviewIfNeeded(state, api);
        return;
      }
      state.activeWidgetId = requestedWidget;
      state.previewRevealedForWidget = null;
      configureTawkApi(state, false);
      if (state.isDashboard) {
        state.hiddenByDashboard = true;
        api.hideWidget?.();
        return;
      }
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

  useEffect(() => {
    if (!enabled()) return;
    const state = getState(normalized, target, dashboard, previewForceShow);
    state.latestLocale = normalized;
    state.desiredWidgetId = target;
    state.isDashboard = dashboard;
    state.previewForceShow = previewForceShow && !isProductionHost();

    if (dashboard) {
      if (state.loaded && !state.hiddenByDashboard) {
        state.hiddenByDashboard = true;
        window.Tawk_API?.hideWidget?.();
      }
      return;
    }

    if (!state.scriptInjected) {
      const bootWidget = readStoredActiveChatWidget() ?? target;
      injectTawkScriptOnce(state, bootWidget);
      return;
    }

    if (state.loaded) {
      syncWidget(state);
    }
  }, [dashboard, normalized, previewForceShow, target]);

  return null;
}

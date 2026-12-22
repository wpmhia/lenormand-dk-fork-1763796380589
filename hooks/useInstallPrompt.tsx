"use client";

import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";

type UmamiWindow = Window & {
  umami?: { track?: (event: string) => void };
  MSStream?: unknown;
};

type BeforeInstallPromptEvent = Event & {
  prompt?: () => Promise<void> | void;
  userChoice?: Promise<{ outcome?: string }>;
};

interface InstallPromptContextValue {
  showInstallPrompt: () => void;
  canShow: boolean;
  isIOS: boolean;
  isInstallable: boolean;
  isVisible: boolean;
  dismiss: () => void;
  install: () => void;
}

const InstallPromptContext = createContext<InstallPromptContextValue>({
  showInstallPrompt: () => {},
  canShow: false,
  isIOS: false,
  isInstallable: false,
  isVisible: false,
  dismiss: () => {},
  install: () => {},
});

export function useInstallPrompt() {
  return useContext(InstallPromptContext);
}

const DISMISSED_KEY = "pwa_install_dismissed_until";
const COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

function getIsInstalled(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function getIsIOS(): boolean {
  if (typeof window === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as UmamiWindow).MSStream;
}

function getIsMobile(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}

function isOnCooldown(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const until = parseInt(localStorage.getItem(DISMISSED_KEY) || "0", 10);
    return Date.now() < until;
  } catch {
    return false;
  }
}

export function InstallPromptProvider({ children }: { children: React.ReactNode }) {
  const [isInstalled, setIsInstalled] = useState(false);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isOnCooldownState, setIsOnCooldownState] = useState(true);
  const [isVisible, setIsVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const deferredRef = useRef<BeforeInstallPromptEvent | null>(null);
  const triggerCountRef = useRef(0);

  useEffect(() => {
    setIsInstalled(getIsInstalled());
    setIsIOS(getIsIOS());
    setIsMobile(getIsMobile());
    setIsOnCooldownState(isOnCooldown());
  }, []);

  useEffect(() => {
    if (isInstalled) return;

    const handler = (e: Event) => {
      // Do not call preventDefault(): suppressing the browser's install prompt without calling
      // prompt() leaves the banner hidden and triggers Chrome's "Banner not shown" warning.
      // Keep the event so the optional custom banner can still offer Install when eligible.
      deferredRef.current = e as BeforeInstallPromptEvent;
      setIsInstallable(true);
    };

    window.addEventListener("beforeinstallprompt", handler);

    const onAppInstalled = () => {
      deferredRef.current = null;
      setIsInstallable(false);
      setIsInstalled(true);
      setIsVisible(false);
      (window as UmamiWindow).umami?.track?.("pwa_installed");
    };

    window.addEventListener("appinstalled", onAppInstalled);

    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsInstalled(true);
    };
    mediaQuery.addEventListener("change", onChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", onAppInstalled);
      mediaQuery.removeEventListener("change", onChange);
    };
  }, [isInstalled]);

  const canShow =
    !isInstalled &&
    !isOnCooldownState &&
    isMobile &&
    (isInstallable || isIOS);

  const showInstallPrompt = useCallback(() => {
    if (!canShow) return false;
    triggerCountRef.current += 1;
    setIsVisible(true);
    (window as UmamiWindow).umami?.track?.("pwa_install_prompt_shown");
    return true;
  }, [canShow]);

  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now() + COOLDOWN_MS));
    } catch {
      // Storage unavailable: dismissing still hides the prompt for this visit.
    }
    setIsOnCooldownState(true);
    setIsVisible(false);
    deferredRef.current = null;
    (window as UmamiWindow).umami?.track?.("pwa_install_prompt_dismissed");
  }, []);

  const install = useCallback(() => {
    const deferred = deferredRef.current;
    if (!deferred || typeof deferred.prompt !== "function") return;
    try {
      const promptResult = deferred.prompt();
      (window as UmamiWindow).umami?.track?.("pwa_install_prompt_clicked");
      const choicePromise: Promise<{ outcome?: string }> | undefined =
        deferred.userChoice ??
        (promptResult && typeof promptResult.then === "function"
          ? promptResult.then(() => ({}))
          : undefined);
      if (choicePromise) {
        choicePromise
          .then((choiceResult) => {
            if (choiceResult?.outcome === "accepted") {
              deferredRef.current = null;
              setIsInstallable(false);
              setIsInstalled(true);
              setIsVisible(false);
            }
          })
          .catch(() => {
            // The browser may have already handled its own install prompt.
          });
      }
    } catch {
      // Leave the browser's own install affordance available if prompt() is refused.
    }
  }, []);

  return (
    <InstallPromptContext.Provider value={{ showInstallPrompt, canShow, isIOS, isInstallable, isVisible, dismiss, install }}>
      {children}
    </InstallPromptContext.Provider>
  );
}

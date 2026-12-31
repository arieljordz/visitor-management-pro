// lib/installPrompt.ts
// Keeps the browser's install offer (Chrome, Edge, Android) until someone clicks "Install app".

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let offer: BeforeInstallPromptEvent | null = null;
const subscribers = new Set<() => void>();

const setOffer = (next: BeforeInstallPromptEvent | null) => {
  offer = next;
  subscribers.forEach((notify) => notify());
};

export const listenForInstallPrompt = () => {
  window.addEventListener("beforeinstallprompt", (event) => setOffer(event as BeforeInstallPromptEvent));
  window.addEventListener("appinstalled", () => setOffer(null));
};

export const subscribeToInstallOffer = (notify: () => void) => {
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
};

export const hasInstallOffer = () => offer !== null;

/** Opens the browser's install dialog. An offer works once; the browser sends a new one if dismissed. */
export const showInstallPrompt = async () => {
  const current = offer;
  if (!current) return;
  setOffer(null);
  await current.prompt();
};

/** Already running as an installed app. */
export const isInstalled = () =>
  !!window.matchMedia?.("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhones and iPads never send an offer; people install from the Share menu. iPads report as Macs. */
export const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

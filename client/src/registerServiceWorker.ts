import { toast } from "sonner";
import { registerSW } from "virtual:pwa-register";

const UPDATE_CHECK_MS = 60 * 60 * 1000;

/** Production only (the dev server has no service worker). Offers new versions instead of reloading by itself. */
export const registerServiceWorker = () => {
  const update = registerSW({
    onNeedRefresh: () =>
      toast.info("A new version is available", {
        id: "app-update",
        description: "Save your work first: the page reloads.",
        duration: Infinity,
        action: { label: "Update", onClick: () => void update() },
      }),
    // The front desk keeps the app open for days, so look for new versions while it runs.
    onRegisteredSW: (_url, registration) => {
      if (!registration) return;
      setInterval(() => {
        if (navigator.onLine) registration.update().catch(() => undefined);
      }, UPDATE_CHECK_MS);
    },
  });
};

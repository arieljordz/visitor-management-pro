import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { hasInstallOffer, isInstalled, isIos, showInstallPrompt, subscribeToInstallOffer } from "@/lib/installPrompt";

/** Whether this browser can install the app, and the action that does it. */
export const useInstallApp = () => {
  const offered = useSyncExternalStore(subscribeToInstallOffer, hasInstallOffer);

  const install = () => {
    if (offered) {
      void showInstallPrompt();
      return;
    }
    toast.info("Install VMS Pro", {
      description: "Tap the Share button in your browser, then Add to Home Screen.",
      duration: 10_000,
    });
  };

  return { canInstall: !isInstalled() && (offered || isIos()), install };
};

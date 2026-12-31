import React from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstallApp } from "@/hooks/useInstallApp";

/** Only shown where the app can be installed and is not yet (see useInstallApp). */
const InstallButton: React.FC = () => {
  const { canInstall, install } = useInstallApp();
  if (!canInstall) return null;
  return (
    <Button type="button" variant="outline" size="sm" onClick={install} aria-label="Install app">
      {/* The narrowest phones have no room for the icon beside the brand. */}
      <Download className="max-[359px]:hidden" aria-hidden />
      <span>Install<span className="max-sm:hidden"> app</span></span>
    </Button>
  );
};

export default InstallButton;

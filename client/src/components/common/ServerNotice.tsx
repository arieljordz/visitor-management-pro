import React, { useSyncExternalStore } from "react";
import { CloudOff, Loader2, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getServerStatus, retryNow, subscribeToServerStatus } from "@/lib/serverStatus";
import { cn } from "@/lib/utils";

const MESSAGES = {
  waking: "The server is waking up. After a quiet time this can take a minute.",
  retrying: "Cannot reach the server. Trying again…",
  stopped: "The server could not be reached.",
  offline: "You are offline. The app continues when you are connected.",
} as const;

interface ServerNoticeProps {
  /** Nothing above it: stay clear of a phone's notch, and above the full-screen spinner (z-50). */
  topOfPage?: boolean;
}

/** Says why the app is waiting for the server. Takes its own space, so it covers nothing. */
const ServerNotice: React.FC<ServerNoticeProps> = ({ topOfPage = false }) => {
  const status = useSyncExternalStore(subscribeToServerStatus, getServerStatus);
  const Icon = status === "offline" ? WifiOff : status === "stopped" ? CloudOff : Loader2;

  // The empty region stays on the page: screen readers only announce changes inside one they know.
  return (
    <div role="status" className={cn("print:hidden", topOfPage && "relative z-[60]")}>
      {status !== "ok" && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-center gap-x-3 gap-y-2 border-b bg-accent py-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] text-sm text-accent-foreground",
            topOfPage && "pt-[max(0.5rem,env(safe-area-inset-top))]",
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <Icon
              className={cn("h-4 w-4 shrink-0", Icon === Loader2 && "animate-spin motion-reduce:animate-none")}
              aria-hidden
            />
            {MESSAGES[status]}
          </span>
          {status === "stopped" && (
            <Button variant="outline" size="sm" className="text-foreground" onClick={retryNow}>
              Try again
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default ServerNotice;

// lib/dataVersion.ts
// Every API answer carries the version of the data (X-Data-Version). It changes only when a
// backup is restored; what this device shows is then out of date, so the page reloads, which
// also empties every cache in memory.

const CHECK_MS = 60_000;

let seen: string | null = null;
let changed = false;
let holds = 0;

const reloadIfChanged = () => {
  if (changed && holds === 0) window.location.reload();
};

export const noteDataVersion = (version: string | null) => {
  if (!version) return;
  if (seen !== null && seen !== version) changed = true;
  seen = version;
  reloadIfChanged();
};

/** Waits with the reload, so that the admin who restores sees the result first. Call the result to let go. */
export const holdReload = () => {
  let held = true;
  holds++;
  return () => {
    if (held) holds--;
    held = false;
    reloadIfChanged();
  };
};

/** Asks now and then, for a device that lies open without anyone using it. */
export const watchDataVersion = (apiBaseUrl: string) => {
  const check = () => {
    if (document.visibilityState !== "visible" || !navigator.onLine) return;
    fetch(`${apiBaseUrl}/api/health`)
      .then((res) => res.ok && noteDataVersion(res.headers.get("X-Data-Version")))
      .catch(() => undefined);
  };
  setInterval(check, CHECK_MS);
  document.addEventListener("visibilitychange", check);
};

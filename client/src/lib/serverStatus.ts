// lib/serverStatus.ts
// Waits for a server that is asleep, offline or restarting. lib/api.ts sends every GET through
// fetchWhenAwake, which retries by itself; ServerNotice shows what is happening.
// Requests that change data never come here, so they are never sent twice.

/** No answer for this long means the server is probably waking up. Faster answers show nothing. */
export const SLOW_MS = 4000;
/** Wait before each retry; the last one repeats. */
export const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000];
export const MAX_RETRIES = 12;

export type ServerStatus = "ok" | "waking" | "retrying" | "stopped" | "offline";

interface Waiting {
  /** "ok" until the request is slow or has failed. */
  status: Exclude<ServerStatus, "offline">;
  retries: number;
  /** Set while paused between attempts: sends the next one now. */
  resume: (() => void) | null;
}

const waiting = new Set<Waiting>();
const subscribers = new Set<() => void>();
let offline = navigator.onLine === false;
let current: ServerStatus = offline ? "offline" : "ok";

/** One status for all requests. "stopped" comes last: it only shows when nothing is still trying. */
const publish = () => {
  const has = (status: ServerStatus) => [...waiting].some((entry) => entry.status === status);
  const next = offline ? "offline" : ((["retrying", "waking", "stopped"] as const).find(has) ?? "ok");
  if (next === current) return;
  current = next;
  subscribers.forEach((notify) => notify());
};

export const getServerStatus = () => current;
export const subscribeToServerStatus = (notify: () => void) => {
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
};

const setStatus = (entry: Waiting, status: Waiting["status"]) => {
  entry.status = status;
  publish();
};

/** Starts the retries again from the beginning ("Try again", or back online). */
export const retryNow = () => {
  for (const entry of [...waiting]) {
    if (!entry.resume) continue; // an attempt is already on its way
    entry.retries = 0;
    entry.status = "retrying";
    entry.resume();
  }
  publish();
};

window.addEventListener("offline", () => {
  offline = true;
  publish();
});
window.addEventListener("online", () => {
  offline = false;
  retryNow();
  publish();
});

/** A gateway error or a page (not JSON) comes from the hosting, not from the API. */
const isFromHosting = (res: Response) => {
  const type = res.headers.get("Content-Type");
  return [502, 503, 504].includes(res.status) || (!!type && !/json/i.test(type));
};

/** Until the next attempt is due. Offline, or after the last retry, until something resumes it. */
const pause = (entry: Waiting, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      entry.resume = null;
      settle();
    };
    const onAbort = () => finish(() => reject(new DOMException("Aborted", "AbortError")));
    if (signal?.aborted) return onAbort();
    signal?.addEventListener("abort", onAbort);
    entry.resume = () => finish(resolve);

    if (navigator.onLine === false) {
      setStatus(entry, "retrying");
    } else if (entry.retries >= MAX_RETRIES) {
      setStatus(entry, "stopped");
    } else {
      const delay = RETRY_DELAYS_MS[Math.min(entry.retries, RETRY_DELAYS_MS.length - 1)];
      entry.retries += 1;
      timer = setTimeout(entry.resume, delay);
      setStatus(entry, "retrying");
    }
  });

/**
 * Sends a GET until the API itself answers; any API answer, errors included, is returned as it is.
 * Rejects only when the request is cancelled. After the last retry it stays pending until
 * `retryNow`, so the page that asked gets its data without a refresh.
 */
export const fetchWhenAwake = async (send: () => Promise<Response>, signal?: AbortSignal): Promise<Response> => {
  const entry: Waiting = { status: "ok", retries: 0, resume: null };
  waiting.add(entry);
  try {
    for (;;) {
      const slow = setTimeout(() => setStatus(entry, "waking"), SLOW_MS);
      try {
        const res = await send();
        if (!isFromHosting(res)) {
          offline = false; // an answer beats what the browser reports
          waiting.forEach((other) => other.resume?.()); // the server is up: no need to wait
          return res;
        }
      } catch (err) {
        if (signal?.aborted || (err as Error).name === "AbortError") throw err;
      } finally {
        clearTimeout(slow);
      }
      await pause(entry, signal);
    }
  } finally {
    waiting.delete(entry);
    publish();
  }
};

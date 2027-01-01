// lib/api.ts
// The only HTTP client in the app. Adds the base URL and Bearer token, unwraps
// { success, data, meta }, retries once after refreshing on 401, and throws ApiError.
// GETs wait for a sleeping or unreachable server (lib/serverStatus.ts); nothing else is sent again.
import { noteDataVersion } from "./dataVersion";
import { fetchWhenAwake } from "./serverStatus";

// Production builds default to the same origin (the API serves the web app), so a missing
// variable can never point a deployed app at localhost.
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.PROD ? "" : "http://localhost:5000")
).replace(/\/$/, "");

export interface FieldError {
  field: string;
  message: string;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  items: T[];
  meta: PageMeta;
}

export class ApiError extends Error {
  readonly status: number;
  readonly errors?: FieldError[];

  constructor(message: string, status: number, errors?: FieldError[]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

// ---------------- Access token ----------------
// Held in memory only (never localStorage), so injected scripts cannot read it from storage.
// A reload starts without it and the session is restored from the httpOnly refresh cookie.
let accessToken: string | null = null;

export const getAccessToken = () => accessToken;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

// Called when a refresh fails, so the app can drop the user to the login page.
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorized = handler;
};

// ---------------- Refresh (single flight) ----------------
let refreshing: Promise<boolean> | null = null;

export const refreshAccessToken = (): Promise<boolean> => {
  if (!refreshing) {
    refreshing = fetch(`${API_BASE_URL}/api/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (res) => {
        if (!res.ok) return false;
        const body = await res.json();
        const token: string | undefined = body?.data?.accessToken;
        if (!token) return false;
        setAccessToken(token);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
};

// ---------------- Request ----------------
type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Sent as JSON; a Blob (a backup file) is sent as it is. */
  body?: unknown;
  headers?: Record<string, string>;
  query?: Query;
  /** Skip the 401 → refresh → retry step (used by the auth endpoints themselves). */
  skipRefresh?: boolean;
  signal?: AbortSignal;
  /** Fail at once instead of waiting for the server (a GET that is a one-off action, such as a download). */
  failFast?: boolean;
}

interface Envelope<T> {
  success: boolean;
  data: T;
  meta?: PageMeta;
  message?: string;
  errors?: FieldError[];
}

const buildUrl = (path: string, query?: Query) => {
  const url = `${API_BASE_URL}/api${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") params.append(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
};

const sendOnce = async (path: string, options: RequestOptions) => {
  const headers: Record<string, string> = { ...options.headers };
  const isFile = options.body instanceof Blob;
  if (options.body !== undefined) headers["Content-Type"] = isFile ? "application/gzip" : "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(buildUrl(path, options.query), {
    method: options.method ?? "GET",
    headers,
    body: isFile ? (options.body as Blob) : options.body !== undefined ? JSON.stringify(options.body) : undefined,
    credentials: "include",
    signal: options.signal,
  });
  noteDataVersion(res.headers.get("X-Data-Version"));
  return res;
};

const send = (path: string, options: RequestOptions) =>
  (options.method ?? "GET") === "GET" && !options.failFast
    ? fetchWhenAwake(() => sendOnce(path, options), options.signal)
    : sendOnce(path, options);

const parse = async <T>(res: Response): Promise<Envelope<T>> => {
  const text = await res.text();
  if (!text) return { success: res.ok, data: undefined as T };
  try {
    return JSON.parse(text) as Envelope<T>;
  } catch {
    throw new ApiError(res.ok ? "Invalid response from server" : `Request failed (${res.status})`, res.status);
  }
};

/** Sends with the token; on 401, refreshes once and resends. */
async function sendWithRefresh(path: string, options: RequestOptions): Promise<Response> {
  let res: Response;
  try {
    res = await send(path, options);
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("Cannot reach the server. Check your connection.", 0);
  }

  if (res.status === 401 && !options.skipRefresh) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      res = await send(path, options);
    } else {
      setAccessToken(null);
      onUnauthorized?.();
    }
  }
  return res;
}

/** Low-level call that returns the whole envelope (data + meta). */
export async function requestEnvelope<T>(path: string, options: RequestOptions = {}): Promise<Envelope<T>> {
  const res = await sendWithRefresh(path, options);
  const body = await parse<T>(res);
  if (!res.ok || body.success === false) {
    throw new ApiError(body.message || `Request failed (${res.status})`, res.status, body.errors);
  }
  return body;
}

/** Returns `data` from the envelope. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (await requestEnvelope<T>(path, options)).data;
}

/** For list endpoints: returns { items, meta }. */
export async function requestPage<T>(path: string, options: RequestOptions = {}): Promise<Paginated<T>> {
  const body = await requestEnvelope<T[]>(path, options);
  const items = body.data ?? [];
  return {
    items,
    meta: body.meta ?? { page: 1, limit: items.length, total: items.length, totalPages: 1 },
  };
}

export interface Download {
  blob: Blob;
  /** From Content-Disposition, else the fallback. */
  filename: string;
  headers: Headers;
}

/**
 * A file from the API (e.g. a CSV export). A plain link can't carry the Bearer token,
 * so the file is fetched here and handed back as a Blob to save.
 */
export const download = (path: string, query?: Query, fallbackName = "download"): Promise<Download> =>
  requestFile(path, { query, failFast: true }, fallbackName);

/** Like `download`, for any request that answers with a file. */
export async function requestFile(path: string, options: RequestOptions, fallbackName: string): Promise<Download> {
  const res = await sendWithRefresh(path, options);
  if (!res.ok) {
    const body = await parse<unknown>(res);
    throw new ApiError(body.message || `Download failed (${res.status})`, res.status, body.errors);
  }
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const filename = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? fallbackName;
  const blob = await res.blob().catch(() => {
    // The connection broke halfway: part of a file must not be saved as if it were whole.
    throw new ApiError("The download was interrupted, so no file was saved. Try again.", 0);
  });
  return { blob, filename, headers: res.headers };
}

/** Hands a Blob to the browser as a file download. */
export const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Let the click start the download before the URL goes away.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const api = {
  get: <T>(path: string, query?: Query, options: Omit<RequestOptions, "method" | "query"> = {}) =>
    request<T>(path, { ...options, query }),
  page: <T>(path: string, query?: Query) => requestPage<T>(path, { query }),
  post: <T>(path: string, body?: unknown, options: Omit<RequestOptions, "method" | "body"> = {}) =>
    request<T>(path, { ...options, method: "POST", body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body }),
  delete: <T = null>(path: string, body?: unknown) => request<T>(path, { method: "DELETE", body }),
  download,
};

/** Human-readable message for any thrown value. */
export const errorMessage = (err: unknown, fallback = "Something went wrong") =>
  err instanceof Error && err.message ? err.message : fallback;

export default api;

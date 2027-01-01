import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { notifyManager, QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ServerNotice from "@/components/common/ServerNotice";
import { api, setAccessToken } from "@/lib/api";
import { authService } from "@/services/auth.service";

const WAKING = "The server is waking up. After a quiet time this can take a minute.";
const RETRYING = "Cannot reach the server. Trying again…";
const STOPPED = "The server could not be reached.";
const OFFLINE = "You are offline. The app continues when you are connected.";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ok = (data: unknown) => json(200, { success: true, data });
const page = (status: number) =>
  new Response("<html></html>", { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
const networkError = () => Promise.reject(new TypeError("Failed to fetch"));

// Results reach the page at once, not in a timer that the fake clock would hold back.
notifyManager.setScheduler(queueMicrotask);

const fetchMock = vi.fn<typeof fetch>();
const notice = () => screen.getByRole("status").textContent;
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** An answer the test sends when it wants to. */
const later = () => {
  let answer!: (res: Response) => void;
  const promise = new Promise<Response>((resolve) => (answer = resolve));
  return { promise, answer };
};

const setOnline = (online: boolean) =>
  act(async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(online);
    window.dispatchEvent(new Event(online ? "online" : "offline"));
  });

const Item = ({ path }: { path: string }) => {
  const { data, error } = useQuery({ queryKey: [path], queryFn: () => api.get<string>(path), retry: false });
  return <p>{error ? `error: ${error.message}` : (data ?? `loading ${path}`)}</p>;
};

let queryClient: QueryClient;

const open = async (...paths: string[]) => {
  render(
    <QueryClientProvider client={queryClient}>
      <ServerNotice />
      {paths.map((path) => (
        <Item key={path} path={path} />
      ))}
    </QueryClientProvider>,
  );
  await pass(0);
};

beforeEach(() => {
  vi.useFakeTimers();
  queryClient = new QueryClient();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  setAccessToken("token");
});

afterEach(async () => {
  cleanup();
  // Let anything still waiting finish, so the next test starts clean.
  fetchMock.mockReset().mockImplementation(async () => ok("done"));
  await setOnline(true);
  await pass(0);
  queryClient.clear(); // its cache timers
  expect(vi.getTimerCount()).toBe(0);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("ServerNotice", () => {
  it("shows nothing for a fast answer", async () => {
    const first = later();
    fetchMock.mockReturnValueOnce(first.promise);
    await open("/a");
    await pass(3999);
    expect(notice()).toBe("");

    await act(async () => first.answer(ok("Data A")));
    await pass(0);
    expect(screen.getByText("Data A")).toBeInTheDocument();
    await pass(10_000);
    expect(notice()).toBe("");
  });

  it("says the server is waking up after 4 seconds, then shows the data", async () => {
    const first = later();
    fetchMock.mockReturnValueOnce(first.promise);
    await open("/a");
    await pass(4000);
    expect(notice()).toBe(WAKING);

    await pass(50_000); // no timeout of our own
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => first.answer(ok("Data A")));
    await pass(0);
    expect(notice()).toBe("");
    expect(screen.getByText("Data A")).toBeInTheDocument();
  });

  it.each([
    ["a network failure", networkError],
    ["a 502", async () => json(502, {})],
    ["a 503 page", async () => page(503)],
    ["a 504", async () => page(504)],
    ["a page instead of JSON", async () => page(200)],
  ])("recovers from %s without a refresh", async (_name, failure) => {
    fetchMock.mockImplementationOnce(failure).mockResolvedValueOnce(ok("Data A"));
    await open("/a");
    expect(notice()).toBe(RETRYING);
    expect(screen.getByText("loading /a")).toBeInTheDocument();

    await pass(1000);
    expect(notice()).toBe("");
    expect(screen.getByText("Data A")).toBeInTheDocument();
  });

  it.each([400, 403, 404, 500])("leaves an API %i alone", async (status) => {
    fetchMock.mockResolvedValueOnce(json(status, { success: false, message: "No" }));
    await open("/a");
    expect(screen.getByText("error: No")).toBeInTheDocument();
    await pass(60_000);
    expect(notice()).toBe("");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("leaves a 401 to the session refresh, which is not repeated", async () => {
    fetchMock.mockImplementation(async () => json(401, { success: false, message: "Expired" }));
    await open("/a");
    await pass(60_000);
    expect(notice()).toBe("");
    expect(screen.getByText("error: Expired")).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => String(url).replace(/.*\/api/, ""))).toEqual(["/a", "/auth/refresh"]);
  });

  it("retries after 1, 2, 4, then 8 seconds, stops after 12, and Try again works", async () => {
    fetchMock.mockImplementation(networkError);
    await open("/a");
    let sent = 1;
    for (const seconds of [1, 2, 4, ...Array<number>(9).fill(8)]) {
      await pass(seconds * 1000 - 1);
      expect(fetchMock).toHaveBeenCalledTimes(sent);
      expect(notice()).toBe(RETRYING);
      await pass(1);
      expect(fetchMock).toHaveBeenCalledTimes(++sent);
    }
    expect(sent).toBe(13);
    expect(notice()).toContain(STOPPED);
    await pass(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(13);

    // Still down: the retries start over.
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await pass(0);
    expect(notice()).toBe(RETRYING);
    fetchMock.mockImplementation(async () => ok("Data A"));
    await pass(1000);
    expect(notice()).toBe("");
    expect(screen.getByText("Data A")).toBeInTheDocument();
  });

  it("puts the offline message first and continues when connected", async () => {
    fetchMock.mockImplementation(networkError);
    await open("/a");
    expect(notice()).toBe(RETRYING);

    await setOnline(false);
    expect(notice()).toBe(OFFLINE);
    await pass(300_000); // waiting offline uses up no retries
    expect(notice()).toBe(OFFLINE);
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(2);

    fetchMock.mockImplementation(async () => ok("Data A"));
    await setOnline(true);
    await pass(0);
    expect(notice()).toBe("");
    expect(screen.getByText("Data A")).toBeInTheDocument();
  });

  it("shows one message until the last waiting request is answered", async () => {
    const a = later();
    const b = later();
    fetchMock.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    await open("/a", "/b");
    await pass(4000);
    expect(screen.getAllByText(WAKING)).toHaveLength(1);

    await act(async () => a.answer(ok("Data A")));
    await pass(0);
    expect(screen.getByText("Data A")).toBeInTheDocument();
    expect(notice()).toBe(WAKING);

    await act(async () => b.answer(ok("Data B")));
    await pass(0);
    expect(notice()).toBe("");
  });

  it("drops a cancelled request, in flight or between retries", async () => {
    await open();
    const cancel = new AbortController();
    fetchMock.mockImplementation(networkError);
    const request = api.get("/a", undefined, { signal: cancel.signal });
    const rejected = expect(request).rejects.toMatchObject({ name: "AbortError" });
    await pass(0);
    expect(notice()).toBe(RETRYING);

    await act(async () => cancel.abort());
    await rejected;
    expect(notice()).toBe("");
    await pass(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const inFlight = new AbortController();
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))),
        ),
    );
    const second = expect(api.get("/b", undefined, { signal: inFlight.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    await pass(4000);
    expect(notice()).toBe(WAKING);
    await act(async () => inFlight.abort());
    await second;
    expect(notice()).toBe("");
  });

  it.each(["post", "put", "patch", "delete"] as const)("never repeats a %s", async (method) => {
    await open();
    fetchMock.mockImplementation(networkError);
    await expect(api[method]("/a", {})).rejects.toMatchObject({ status: 0 });
    await pass(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(notice()).toBe("");
  });

  it("restores the session once the server is up, sending the refresh only once", async () => {
    await open();
    setAccessToken(null);
    let up = false;
    fetchMock.mockImplementation(async (url) => {
      if (!up) throw new TypeError("Failed to fetch");
      if (String(url).endsWith("/health")) return json(200, { ok: true });
      if (String(url).endsWith("/auth/refresh")) return ok({ accessToken: "new" });
      return ok({ user: { name: "Ada" } });
    });
    const session = authService.initialize();
    await pass(3000);
    expect(notice()).toBe(RETRYING);
    expect(fetchMock.mock.calls.every(([url]) => String(url).endsWith("/health"))).toBe(true);

    up = true;
    await pass(4000);
    await expect(session).resolves.toEqual({ name: "Ada" });
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/auth/refresh"))).toHaveLength(1);
    expect(notice()).toBe("");
  });
});

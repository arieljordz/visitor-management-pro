import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, requestPage, setAccessToken, setUnauthorizedHandler, getAccessToken } from "@/lib/api";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  setAccessToken("old-token");
  setUnauthorizedHandler(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const urlOf = (call: Parameters<typeof fetch>) => String(call[0]);
const headersOf = (call: Parameters<typeof fetch>) => (call[1]?.headers ?? {}) as Record<string, string>;

describe("api client", () => {
  it("sends the Bearer token and unwraps data", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { success: true, data: { id: "1" } }));

    const data = await api.get<{ id: string }>("/visitors/1");

    expect(data).toEqual({ id: "1" });
    const call = fetchMock.mock.calls[0];
    expect(urlOf(call)).toBe("http://localhost:5000/api/visitors/1");
    expect(headersOf(call).Authorization).toBe("Bearer old-token");
    expect(call[1]?.credentials).toBe("include");
  });

  it("builds query strings and skips empty values", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { success: true, data: [] }));
    await api.page("/visitors", { page: 2, limit: 5, search: "", sortOrder: "asc" });
    expect(urlOf(fetchMock.mock.calls[0])).toBe("http://localhost:5000/api/visitors?page=2&limit=5&sortOrder=asc");
  });

  it("returns items and meta.total for list endpoints", async () => {
    fetchMock.mockResolvedValueOnce(
      json(200, { success: true, data: [{ id: "a" }], meta: { page: 1, limit: 10, total: 42, totalPages: 5 } }),
    );
    const page = await requestPage<{ id: string }>("/visitors");
    expect(page.items).toHaveLength(1);
    expect(page.meta.total).toBe(42);
  });

  it("on 401 refreshes once and retries with the new token", async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { success: false, message: "Access token has expired" }))
      .mockResolvedValueOnce(json(200, { success: true, data: { accessToken: "new-token" } }))
      .mockResolvedValueOnce(json(200, { success: true, data: { ok: 1 } }));

    const data = await api.get("/auth/me");

    expect(data).toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(urlOf(fetchMock.mock.calls[1])).toBe("http://localhost:5000/api/auth/refresh");
    expect(headersOf(fetchMock.mock.calls[2]).Authorization).toBe("Bearer new-token");
    expect(getAccessToken()).toBe("new-token");
  });

  it("shares one refresh between concurrent 401s", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) return json(200, { success: true, data: { accessToken: "new-token" } });
      return getAccessToken() === "new-token" && fetchMock.mock.calls.some((c) => urlOf(c).endsWith("/auth/refresh"))
        ? json(200, { success: true, data: url })
        : json(401, { success: false, message: "expired" });
    });

    await Promise.all([api.get("/a"), api.get("/b"), api.get("/c")]);

    const refreshCalls = fetchMock.mock.calls.filter((c) => urlOf(c).endsWith("/auth/refresh"));
    expect(refreshCalls).toHaveLength(1);
  });

  it("signs out when the refresh fails", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    fetchMock
      .mockResolvedValueOnce(json(401, { success: false, message: "expired" }))
      .mockResolvedValueOnce(json(401, { success: false, message: "Invalid or expired refresh token" }));

    await expect(api.get("/auth/me")).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2); // no second retry
  });

  it("does not refresh for auth endpoints that opt out", async () => {
    fetchMock.mockResolvedValueOnce(json(401, { success: false, message: "Invalid credentials" }));
    await expect(api.post("/auth/login", { email: "a", password: "b" }, { skipRefresh: true })).rejects.toThrow(
      "Invalid credentials",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws a typed ApiError with field errors", async () => {
    fetchMock.mockResolvedValueOnce(
      json(400, { success: false, message: "Validation failed", errors: [{ field: "body.email", message: "Invalid" }] }),
    );
    const err = (await api.post("/visitors", {}).catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(400);
    expect(err.errors).toEqual([{ field: "body.email", message: "Invalid" }]);
  });

  it("turns a network failure of a change into a friendly ApiError", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(api.post("/visitors", {})).rejects.toMatchObject({ status: 0, message: expect.stringMatching(/reach the server/) });
  });
});

describe("api.download", () => {
  it("fetches the file with the token and reads the filename", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("a,b\r\n", {
        status: 200,
        headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="visits-2026-12-01.csv"' },
      }),
    );
    const file = await api.download("/visits/export.csv", { from: "2026-12-01", q: "" });
    expect(urlOf(fetchMock.mock.calls[0])).toBe("http://localhost:5000/api/visits/export.csv?from=2026-12-01");
    expect(headersOf(fetchMock.mock.calls[0]).Authorization).toBe("Bearer old-token");
    expect(file.filename).toBe("visits-2026-12-01.csv");
    expect(await file.blob.text()).toBe("a,b\r\n");
  });

  it("refreshes on 401 and throws the server's message on errors", async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { success: false, message: "Expired" }))
      .mockResolvedValueOnce(json(200, { success: true, data: { accessToken: "new-token" } }))
      .mockResolvedValueOnce(json(400, { success: false, message: "The start date is after the end date" }));
    await expect(api.download("/visits/export.csv")).rejects.toMatchObject({
      status: 400,
      message: "The start date is after the end date",
    });
    expect(headersOf(fetchMock.mock.calls[2]).Authorization).toBe("Bearer new-token");
  });
});

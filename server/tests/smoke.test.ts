import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../src/app";

describe("app smoke test", () => {
  it("GET /api/health returns ok", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it("returns a JSON 404 for an unknown route", async () => {
    const res = await request(app).get("/api/__does-not-exist__");
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ success: false });
  });

  it("allows CORS for an allowed origin only", async () => {
    const ok = await request(app).get("/api/health").set("Origin", "http://localhost:8080");
    expect(ok.headers["access-control-allow-origin"]).toBe("http://localhost:8080");
    const blocked = await request(app).get("/api/health").set("Origin", "https://evil.example");
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

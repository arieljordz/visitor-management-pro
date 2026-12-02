import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../src/app";

describe("app smoke test", () => {
  it("returns a JSON 404 for an unknown route", async () => {
    const res = await request(app).get("/api/__does-not-exist__");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

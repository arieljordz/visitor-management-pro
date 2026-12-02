import { describe, expect, it } from "vitest";
import { envSchema } from "../src/config/env";

const base = { JWT_SECRET: "x".repeat(32), JWT_REFRESH_SECRET: "y".repeat(32) };

describe("deployment settings", () => {
  it("refuses to run on Render outside production mode", () => {
    const res = envSchema.safeParse({ ...base, RENDER: "true" });
    expect(res.success).toBe(false);
    expect(res.error!.issues[0].path).toEqual(["NODE_ENV"]);
    expect(envSchema.safeParse({ ...base, RENDER: "true", NODE_ENV: "production" }).success).toBe(true);
  });

  it("reads the proxy hop count, defaulting to one", () => {
    expect(envSchema.parse(base).TRUST_PROXY).toBe(1);
    expect(envSchema.parse({ ...base, TRUST_PROXY: "2" }).TRUST_PROXY).toBe(2);
    expect(envSchema.safeParse({ ...base, TRUST_PROXY: "-1" }).success).toBe(false);
  });
});

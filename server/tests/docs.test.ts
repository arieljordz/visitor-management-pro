import { execFileSync } from "child_process";
import request from "supertest";
import type { Router } from "express";
import { describe, expect, it } from "vitest";
import app from "../src/app";
import { buildOpenApiDocument, ENDPOINTS } from "../src/docs/openapi";
import appointments from "../src/routes/appointment.routes";
import auth from "../src/routes/auth.routes";
import backup from "../src/routes/backup.routes";
import dashboard from "../src/routes/dashboard.routes";
import sites from "../src/routes/site.routes";
import users from "../src/routes/user.routes";
import visitors from "../src/routes/visitor.routes";
import visits from "../src/routes/visit.routes";
import routes from "../src/routes";

const mounted: Record<string, Router> = { appointments, auth, backup, dashboard, sites, users, visitors, visits };

type Layer = { route?: { path: string; methods: Record<string, boolean> } };
const realRoutes = Object.entries(mounted).flatMap(([prefix, router]) =>
  (router.stack as unknown as Layer[]).flatMap(({ route }) =>
    route ? Object.keys(route.methods).map((m) => `${m} /${prefix}${route.path === "/" ? "" : route.path}`) : [],
  ),
);

describe("API reference", () => {
  it("lists exactly the routes that exist", () => {
    expect(realRoutes.length).toBeGreaterThan(30);
    expect(routes.stack).toHaveLength(Object.keys(mounted).length); // a new router must be added above
    expect(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort()).toEqual([...realRoutes].sort());
  });

  it("takes request fields from the validation schemas", () => {
    const { paths } = buildOpenApiDocument();
    const body = JSON.stringify(paths["/api/visits/walk-in"].post!.requestBody);
    for (const field of ["visitorId", "firstname", "hostId", "purpose"]) expect(body).toContain(field);
    const query = paths["/api/visits"].get!.parameters!.map((p) => ("name" in p ? p.name : ""));
    expect(query).toEqual(expect.arrayContaining(["from", "to", "status", "page", "sortColumn"]));
    expect(paths["/api/auth/login"].post!.security).toEqual([]);
  });

  it("is served outside production", async () => {
    expect((await request(app).get("/api/docs/")).text).toContain("swagger-ui");
    expect((await request(app).get("/api/docs/openapi.json")).body.openapi).toBe("3.0.3");
  });

  // Starts a second process, which is slow on a busy machine.
  it("does not exist in production", { timeout: 120_000 }, () => {
    const script = `
      const request = require("supertest");
      const app = require("./src/app").default;
      Promise.all(["/api/docs/", "/api/docs/openapi.json"].map((p) => request(app).get(p)))
        .then((r) => { console.log("STATUS " + r.map((x) => x.status).join(",")); process.exit(0); });`;
    const out = execFileSync(process.execPath, ["-r", "ts-node/register/transpile-only", "-e", script], {
      env: { ...process.env, NODE_ENV: "production" },
      encoding: "utf8",
    });
    expect(out).toContain("STATUS 404,404");
  });
});

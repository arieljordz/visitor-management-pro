import { createHash } from "crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { PASSWORD, createUser, refreshCookie } from "./helpers/factory";

// A stand-in for client/dist, so these tests need no frontend build. The script has
// Windows line breaks, because browsers hash it with plain ones.
const THEME_SCRIPT = '\r\n  document.documentElement.classList.add("dark");\r\n';
const FILES: Record<string, string> = {
  "index.html": `<!doctype html><script>${THEME_SCRIPT}</script><script type="module" src="/assets/index-abc123.js"></script><div id="root"></div>`,
  "sw.js": "// service worker",
  "manifest.webmanifest": "{}",
  "robots.txt": "User-agent: *",
  "assets/index-abc123.js": "console.log('app')",
  "images/icon.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>",
  ".env": "SECRET=must-not-be-served",
};

let root: string;
let web: ReturnType<typeof createApp>;

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "vms-web-"));
  for (const [name, content] of Object.entries(FILES)) {
    const file = path.join(root, "dist", name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  writeFileSync(path.join(root, "outside.txt"), "outside the build");
  web = createApp(path.join(root, "dist"));
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

const isIndex = (res: request.Response) => (res.text ?? "").includes('id="root"');

describe("pages", () => {
  it.each(["/", "/dashboard", "/visits/64b0c0c0c0c0c0c0c0c0c0c0/badge", "/reset-password/abc_DEF-123", "/login?next=a.b"])(
    "GET %s returns the web app, so opening or refreshing it works",
    async (url) => {
      const res = await request(web).get(url);
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/text\/html/);
      expect(isIndex(res)).toBe(true);
      expect(res.headers["cache-control"]).toBe("no-cache");
    },
  );

  it("answers HEAD, but not POST", async () => {
    expect((await request(web).head("/login")).status).toBe(200);
    expect((await request(web).post("/login")).status).toBe(404);
  });
});

describe("files", () => {
  it("caches hashed assets for a year", async () => {
    const res = await request(web).get("/assets/index-abc123.js");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/javascript/);
    expect(res.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
  });

  it.each(["/index.html", "/sw.js", "/manifest.webmanifest", "/robots.txt", "/images/icon.svg"])(
    "always rechecks %s",
    async (url) => {
      const res = await request(web).get(url);
      expect(res.status).toBe(200);
      expect(res.headers["cache-control"]).toBe("no-cache");
      const again = await request(web).get(url).set("If-None-Match", res.headers.etag);
      expect(again.status).toBe(304);
    },
  );
});

describe("404s", () => {
  it.each([
    ["missing asset", "/assets/gone-123.js"],
    ["missing asset without an extension", "/assets/gone"],
    ["missing image", "/images/gone.png"],
    ["missing file", "/favicon.ico"],
    ["folder", "/images"],
    ["dotfile that exists", "/.env"],
    ["encoded dotfile", "/%2eenv"],
    ["file in a dot folder", "/.git/config"],
    ["path outside the build", "/..%2foutside.txt"],
    ["path outside the build (backslash)", "/..%5coutside.txt"],
    ["malformed address", "/%E0%A4%A"],
    ["null byte", "/%00"],
    ["malformed API address", "/api/auth/invite/%E0%A4%A"],
    ["unknown API address", "/api/nope"],
    ["API root", "/api"],
    ["API in capitals", "/API/nope"],
    ["encoded API address", "/%61pi/nope"],
  ])("%s: %s", async (_name, url) => {
    const res = await request(web).get(url);
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(isIndex(res)).toBe(false);
    expect(res.headers["cache-control"]).toBe("no-store");
  });
});

describe("security headers", () => {
  it("lets pages load only from the app's own address", async () => {
    const { headers } = await request(web).get("/dashboard");
    const csp = headers["content-security-policy"];
    const hash = createHash("sha256").update(THEME_SCRIPT.replace(/\r\n/g, "\n")).digest("base64");
    expect(csp).toContain(`script-src 'self' 'sha256-${hash}';`);
    expect(csp).toContain("connect-src 'self';");
    expect(csp).toContain("img-src 'self' data:;");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/https?:/);
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["strict-transport-security"]).toBeDefined();
  });

  it("gives the API the same headers with and without the web app", async () => {
    const [withWeb, apiOnly] = await Promise.all([web, createApp()].map((a) => request(a).get("/api/health")));
    expect(withWeb.headers["content-security-policy"]).toBe(apiOnly.headers["content-security-policy"]);
    expect(withWeb.headers["content-security-policy"]).toContain("script-src 'self';");
  });
});

describe("API-only mode", () => {
  it.each([
    ["no folder given (development)", () => undefined],
    ["no build in the folder", () => path.join(root, "missing")],
  ])("%s", async (_name, dir) => {
    const api = createApp(dir());
    expect((await request(api).get("/api/health")).body).toEqual({ ok: true });
    for (const url of ["/", "/dashboard", "/assets/index-abc123.js", "/%E0%A4%A"]) {
      const res = await request(api).get(url);
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    }
  });
});

describe("CORS and the request limit", () => {
  const OTHER_SITE = "https://evil.example";
  const ALLOWED = "http://localhost:8080"; // CLIENT_URLS in helpers/setup.ts

  afterEach(() => {
    process.env.NODE_ENV = "test";
    env.isProduction = false;
  });

  it("does not apply CORS to pages and files", async () => {
    for (const url of ["/dashboard", "/assets/index-abc123.js"]) {
      const res = await request(web).get(url).set("Origin", OTHER_SITE);
      expect(res.status).toBe(200);
      expect(res.headers["access-control-allow-credentials"]).toBeUndefined();
    }
  });

  it("does not count pages and files toward the limit", async () => {
    process.env.NODE_ENV = "limits-on"; // the limiters are off only under "test"
    const remaining = async () => {
      const res = await request(web).post("/api/auth/refresh");
      return Number(/r=(\d+)/.exec(res.headers.ratelimit)?.[1]);
    };
    const before = await remaining();
    for (const url of ["/", "/dashboard", "/assets/index-abc123.js"]) {
      expect((await request(web).get(url)).headers.ratelimit).toBeUndefined();
    }
    expect(await remaining()).toBe(before - 1);
  });

  it("accepts a sign-in from the app's address and keeps the session after a reload", async () => {
    await createUser();
    env.isProduction = true;
    const res = await request(web)
      .post("/api/auth/login")
      .set("Origin", ALLOWED)
      .send({ email: "admin@example.com", password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe(ALLOWED);

    const cookie = refreshCookie(res)!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const reload = await request(web)
      .post("/api/auth/refresh")
      .set("Origin", ALLOWED)
      .set("Cookie", cookie.split(";")[0]);
    expect(reload.status).toBe(200);
    expect(reload.body.data.accessToken).toBeTruthy();
  });

  it("gives other sites no permission to sign in", async () => {
    // The browser asks first, gets no permission, and never sends the sign-in.
    const preflight = await request(web)
      .options("/api/auth/login")
      .set("Origin", OTHER_SITE)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type");
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();

    // A plain form post needs no permission, but its body is not read.
    await createUser();
    const form = await request(web)
      .post("/api/auth/login")
      .set("Origin", OTHER_SITE)
      .type("form")
      .send({ email: "admin@example.com", password: PASSWORD });
    expect(form.status).toBe(400);
    expect(refreshCookie(form)).toBeUndefined();
  });
});

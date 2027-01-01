// The app opened from its service worker while the server cannot answer. The browser talks to the
// test server through a small proxy, so "the server" can be stopped without touching the real one.
import http from "node:http";
import type { AddressInfo } from "node:net";
import { data, expect, signIn, test as base } from "./fixtures";

interface Server {
  url: string;
  /** Nothing listens on the address any more. */
  stop: () => Promise<void>;
  start: () => Promise<void>;
  /** Requests stay unanswered, as while the hosting starts the server, until `release`. */
  hold: () => void;
  release: () => void;
}

const test = base.extend<{ server: Server }>({
  // eslint-disable-next-line no-empty-pattern
  server: async ({}, provide) => {
    let held: (() => void)[] | null = null;
    const proxy = http.createServer((req, res) => {
      const forward = () => {
        const upstream = http.request(
          { host: "localhost", port: data.port, path: req.url, method: req.method, headers: req.headers },
          (answer) => {
            res.writeHead(answer.statusCode ?? 502, answer.headers);
            answer.pipe(res);
          },
        );
        upstream.on("error", () => res.destroy());
        req.pipe(upstream);
      };
      if (held) held.push(forward);
      else forward();
    });
    const listen = (port: number) => new Promise<void>((done) => proxy.listen(port, "localhost", done));
    await listen(0);
    const { port } = proxy.address() as AddressInfo;
    const stop = () =>
      new Promise<void>((done) => {
        proxy.close(() => done());
        proxy.closeAllConnections();
      });

    await provide({
      url: `http://localhost:${port}`,
      stop,
      start: () => listen(port),
      hold: () => {
        held = [];
      },
      release: () => {
        const requests = held ?? [];
        held = null;
        requests.forEach((forward) => forward());
      },
    });
    if (proxy.listening) await stop();
  },
  baseURL: async ({ server }, provide) => provide(server.url),
});

test.use({ serviceWorkers: "allow" });

test("a second visit opens while the server is stopped, and continues when it is back", async ({ page, server }) => {
  await signIn(page, "admin");
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await server.stop();

  await page.goto("/dashboard");
  await expect(page.getByRole("status").getByText("Cannot reach the server. Trying again…")).toBeVisible();
  await page.evaluate(() => Object.assign(window, { sameVisit: true }));

  await server.start();
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Cannot reach the server")).toHaveCount(0);
  expect(await page.evaluate(() => "sameVisit" in window)).toBe(true); // no page refresh

  // Only the app's own files are stored, never an API answer.
  const cached = await page.evaluate(async () => {
    const caches_ = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()));
    return caches_.flat().map((request) => new URL(request.url).pathname);
  });
  expect(cached).toContain("/index.html");
  expect(cached.filter((path) => path.startsWith("/api"))).toEqual([]);
});

test("a signed-out visitor on a phone sees that the server is waking up", async ({ page, server }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/login");
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));

  server.hold();
  await page.goto("/login");
  const message = page.getByText("The server is waking up.");
  await expect(message).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // Not behind the full-screen spinner.
  expect(
    await message.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    }),
  ).toBe(true);

  server.release();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(message).toHaveCount(0);
});

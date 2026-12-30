import { test as base, expect, type Page } from "@playwright/test";
import data from "./test-data.json" with { type: "json" };

export { data, expect };
export type Role = keyof typeof data.users;

/** `page` that can only reach the test server, so a wrong build can never touch a live one. */
export const test = base.extend({
  page: async ({ page, baseURL }, provide) => {
    const blocked: string[] = [];
    await page.route(
      (url) => url.protocol.startsWith("http") && url.origin !== baseURL,
      (route) => {
        blocked.push(new URL(route.request().url()).origin);
        return route.abort();
      },
    );
    await provide(page);
    expect(blocked, "requests to other servers").toEqual([]);
  },
});

/** `stay` signs in on the login page already open, keeping the page the app will return to. */
export const signIn = async (page: Page, role: Role, { stay = false } = {}) => {
  if (!stay) await page.goto("/login");
  await page.getByLabel("Email address").fill(data.users[role].email);
  await page.getByLabel("Password", { exact: true }).fill(data.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  // Not a page heading: the app may return to a page that was opened while signed out.
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
};

export const signOut = async (page: Page) => {
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Logout" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Logout" }).click();
  await expect(page).toHaveURL(/\/login$/);
};

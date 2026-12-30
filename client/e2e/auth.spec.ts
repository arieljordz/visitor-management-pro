import { data, expect, signIn, signOut, test } from "./fixtures";

test("a signed-out visitor is sent to the login page", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("a wrong password shows an error and stays on the login page", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(data.users.admin.email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Invalid credentials");
  await expect(page).toHaveURL(/\/login$/);
});

test("signing in survives a reload, and signing out ends the session", async ({ page }) => {
  await signIn(page, "admin");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

  await signOut(page);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("after a logout, the next person starts on the dashboard", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/users");
  await signOut(page);

  await signIn(page, "host");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
});

test("a link opened while signed out is shown after signing in", async ({ page }) => {
  await page.goto("/appointments?view=requests");
  await expect(page).toHaveURL(/\/login$/);
  await signIn(page, "host", { stay: true });
  await expect(page).toHaveURL(/\/appointments\?view=requests$/);
});

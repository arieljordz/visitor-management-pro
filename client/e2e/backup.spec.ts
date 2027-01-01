import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { data, expect, signIn, test } from "./fixtures";

const download = async (page: Page, button: string) => {
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: button }) });
  await form.getByLabel("Your password").fill(data.password);
  const [file] = await Promise.all([page.waitForEvent("download"), form.getByRole("button", { name: button }).click()]);
  expect(file.suggestedFilename()).toMatch(/^visitor-management-pro-\d{4}-\d\d-\d\d-\d{4}\.jsonl\.gz$/);
  return file.path();
};

const visitorNames = (page: Page) => page.getByText(/Elena Expected|Added Later/);

test("an admin backs up, changes data, restores it, and other devices reload", async ({ page, browser, baseURL }) => {
  await signIn(page, "admin");
  await page.goto("/backup");

  // A wrong password gives no file.
  const first = page.locator("form").first();
  await first.getByLabel("Your password").fill("wrong-password");
  await first.getByRole("button", { name: "Download a backup" }).click();
  await expect(first.getByText("Incorrect password")).toBeVisible();
  const backup = await download(page, "Download a backup");

  // Someone at the front desk, on another device.
  const other = await browser.newContext({ baseURL });
  const desk = await other.newPage();
  await signIn(desk, "receptionist");
  await desk.goto("/visitors");

  await page.goto("/visitors");
  await expect(visitorNames(page).first()).toBeVisible();
  const added = await page.evaluate(async () => {
    const { data } = await (await fetch("/api/auth/refresh", { method: "POST" })).json();
    const res = await fetch("/api/visitors", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.accessToken}` },
      body: JSON.stringify({ firstname: "Added", lastname: "Later" }),
    });
    return res.status;
  });
  expect(added).toBe(201);
  await page.reload();
  await expect(page.getByText("Added Later").first()).toBeVisible();

  await page.goto("/backup");
  // A damaged file is refused.
  const bytes = readFileSync(backup);
  const upload = page.getByLabel("Choose a backup file");
  await upload.setInputFiles({ name: "cut.jsonl.gz", mimeType: "application/gzip", buffer: bytes.subarray(0, bytes.length - 30) });
  await expect(page.getByRole("alert").filter({ hasText: "This file is incomplete" })).toBeVisible();

  await upload.setInputFiles({ name: "backup.jsonl.gz", mimeType: "application/gzip", buffer: bytes });
  await expect(page.getByRole("row", { name: /^Visitors/ })).toBeVisible();
  const [now, then] = (await page.getByRole("row", { name: /^Visitors/ }).getByRole("cell").allTextContents()).slice(1).map(Number);
  expect(now).toBe(then + 1);

  const restore = page.getByRole("button", { name: "Restore this backup…" });
  await expect(restore).toBeDisabled();
  await download(page, "Download the current data");
  await restore.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Type RESTORE to confirm").fill("RESTORE");
  await dialog.getByLabel("Your password").fill(data.password);
  await dialog.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(dialog.getByText("Backup restored")).toBeVisible({ timeout: 30_000 });

  // The admin is still signed in after the reload, and the added visitor is gone.
  await dialog.getByRole("button", { name: "Reload the app" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Backup" })).toBeVisible();
  await page.goto("/visitors");
  await expect(page.getByText("Elena Expected").first()).toBeVisible();
  await expect(page.getByText("Added Later")).toHaveCount(0);

  // The other device notices by itself, and its user signs in again with the same password.
  await desk.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(desk).toHaveURL(/\/login$/);
  await signIn(desk, "receptionist", { stay: true });
  await other.close();
});

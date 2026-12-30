import { data, expect, signIn, test } from "./fixtures";

const elena = `${data.expectedVisitor.firstname} ${data.expectedVisitor.lastname}`;

test.beforeEach(async ({ page }) => {
  // The badge page prints by itself. Count the calls instead, so no print dialog opens.
  await page.addInitScript({
    content: "window.printCalls = 0; window.print = () => { window.printCalls += 1; };",
  });
  await signIn(page, "receptionist");
  await page.goto("/front-desk");
});

test("an expected visitor is checked in, gets a badge and is checked out", async ({ page }) => {
  await page.getByRole("textbox", { name: "Scan or search" }).fill("Elena");
  const today = page.locator("section").filter({ hasText: "Today's visits" });
  await today.getByRole("button", { name: "Check in & print badge" }).click();

  // The badge prints once, then the app returns to the front desk.
  await expect(page).toHaveURL(/\/visits\/[^/]+\/badge\?print=1$/);
  await expect(page.getByText(elena, { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Visit QR code" })).toBeVisible();
  await expect.poll(() => page.evaluate("window.printCalls")).toBe(1);
  await page.evaluate("window.dispatchEvent(new Event('afterprint'))");
  await expect(page).toHaveURL(/\/front-desk$/);

  await page.goto("/on-site");
  const row = page.getByRole("row", { name: new RegExp(elena) });
  await expect(row).toContainText(data.users.host.name);
  await row.getByRole("button", { name: `Check out ${elena}` }).click();
  await expect(row).toHaveCount(0);
});

test("a walk-in is checked in at once and appears on site", async ({ page }) => {
  await page.getByRole("button", { name: "Walk-in" }).click();
  const dialog = page.getByRole("dialog", { name: "Walk-in" });
  await dialog.getByLabel("First name").fill("Wanda");
  await dialog.getByLabel("Last name").fill("Walkin");
  await dialog.getByRole("combobox", { name: "Visiting" }).click();
  await page.getByRole("option", { name: data.users.host.name }).click();
  await dialog.getByLabel("Purpose").fill("Delivery");
  await dialog.getByRole("button", { name: "Check in & print badge" }).click();
  await expect(page).toHaveURL(/\/visits\/[^/]+\/badge\?print=1$/);

  await page.goto("/on-site");
  await expect(page.getByRole("row", { name: /Wanda Walkin/ })).toContainText("Walk-in");
});

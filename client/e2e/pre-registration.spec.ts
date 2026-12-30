import { data, expect, signIn, signOut, test } from "./fixtures";

/** Today at 23:30 in the test site's zone, as a datetime-local value ("2026-01-31T23:30"). */
const lateToday = () => `${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date())}T23:30`;

test("reception adds a visitor and finds them by search", async ({ page }) => {
  await signIn(page, "receptionist");
  await page.getByRole("link", { name: "Visitors", exact: true }).click();
  await page.getByRole("button", { name: "Add visitor" }).click();

  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByLabel("First name")).toHaveAttribute("aria-invalid", "true");

  await dialog.getByLabel("First name").fill("Nadia");
  await dialog.getByLabel("Last name").fill("Newcomer");
  await dialog.getByLabel("Email").fill("nadia@visitor.test");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("searchbox", { name: "Search visitors..." }).fill("Nadia");
  await expect(page.getByRole("heading", { name: "Visitor list (1)" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Nadia Newcomer/ })).toBeVisible();
});

test("a booking the host approves is expected at the front desk", async ({ page }) => {
  // Reception books for the host, so it needs approval.
  await signIn(page, "receptionist");
  await page.goto("/appointments");
  await page.getByRole("button", { name: "Add appointment" }).click();

  const dialog = page.getByRole("dialog", { name: "Book an Appointment" });
  await dialog.getByRole("tab", { name: "New visitor" }).click();
  await dialog.getByLabel("First name").fill("Paolo");
  await dialog.getByLabel("Last name").fill("Planned");
  await dialog.getByLabel("Email").fill("paolo@visitor.test");
  await dialog.getByRole("combobox", { name: "Host" }).click();
  await page.getByRole("option", { name: data.users.host.name }).click();
  await dialog.getByLabel("Purpose").fill("Project kickoff");
  await dialog.getByLabel("Date and time").fill(lateToday());
  await dialog.getByRole("button", { name: "Book" }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole("row", { name: /Paolo Planned/ });
  await expect(row).toContainText("Pending");
  await expect(row.getByRole("button", { name: /^Approve/ })).toHaveCount(0);
  await signOut(page);

  await signIn(page, "host");
  await page.goto("/appointments?view=requests");
  await page.getByRole("button", { name: "Approve Paolo Planned" }).click();
  await expect(page.getByText("Nothing waiting for a decision.")).toBeVisible();
  await page.getByRole("tab", { name: "All" }).click();
  await expect(row).toContainText("Approved");
  await signOut(page);

  await signIn(page, "receptionist");
  await page.goto("/front-desk");
  const expected = page.getByRole("listitem").filter({ hasText: "Paolo Planned" });
  await expect(expected).toContainText(`Project kickoff with ${data.users.host.name}`);
  await expect(expected.getByRole("button", { name: "Check in & print badge" })).toBeEnabled();
});

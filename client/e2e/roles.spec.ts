import { expect, signIn, test, type Role } from "./fixtures";

// Written out rather than imported from src/lib/access.ts, so a mistake there fails here.
const PAGES: Record<string, string> = {
  Dashboard: "/dashboard",
  "Front Desk": "/front-desk",
  "On Site": "/on-site",
  Appointments: "/appointments",
  Visitors: "/visitors",
  Users: "/users",
  Reports: "/reports",
  Backup: "/backup",
  Settings: "/settings",
};
const ALLOWED: Record<Role, string[]> = {
  admin: Object.keys(PAGES),
  receptionist: Object.keys(PAGES).filter((name) => name !== "Users" && name !== "Backup"),
  host: ["Dashboard", "Appointments", "Settings"],
};

for (const role of Object.keys(ALLOWED) as Role[]) {
  test(`${role} sees and opens only the pages of that role`, async ({ page }) => {
    await signIn(page, role);
    const menu = page.getByRole("navigation", { name: "Main navigation" });
    await expect(menu.getByRole("link")).toHaveText(ALLOWED[role]);

    for (const [name, path] of Object.entries(PAGES)) {
      await page.goto(path);
      const title = ALLOWED[role].includes(name) ? name : "You don't have access to this page";
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    }
  });
}

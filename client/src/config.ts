// config.ts
// Settings that are edited by hand and are the same in every environment.

export interface DemoAccount {
  /** Name shown on the login page. */
  role: string;
  email: string;
  password: string;
}

// Test accounts anyone can use, shown on the login page.
// BEFORE OPENING TO REAL USERS: empty this list (`[]`) to hide the panel, and
// change these passwords or disable the accounts. Hiding them is not enough.
export const DEMO_ACCOUNTS: DemoAccount[] = [
  { role: "Visitor", email: "visitor@demo.test", password: "Visitor@12345" }, // app role: host
  { role: "Staff", email: "staff@demo.test", password: "Staff@12345" }, // app role: receptionist
  { role: "Admin", email: "admin@demo.test", password: "Admin@12345" }, // app role: admin
];

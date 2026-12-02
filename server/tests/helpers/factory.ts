import request from "supertest";
import app from "../../src/app";
import User from "../../src/models/User.model";

export const PASSWORD = "Passw0rd!";

export const createUser = async (overrides: Record<string, unknown> = {}) =>
  User.create({
    name: "Admin User",
    email: "admin@example.com",
    password: PASSWORD,
    role: "admin",
    isEmailVerified: true,
    ...overrides,
  });

/** Creates an admin and returns a Bearer header for it. */
export const loginAsAdmin = async () => {
  const user = await createUser();
  const res = await request(app).post("/api/auth/login").send({ email: user.email, password: PASSWORD });
  return { user, token: res.body.data.accessToken as string, auth: { Authorization: `Bearer ${res.body.data.accessToken}` } };
};

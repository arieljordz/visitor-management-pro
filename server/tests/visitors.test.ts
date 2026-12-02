import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import { PASSWORD, createUser, loginAsAdmin } from "./helpers/factory";

const visitor = (n: number, overrides: Record<string, unknown> = {}) => ({
  firstname: `Jane${n}`,
  middlename: "Quinn",
  lastname: "Doe",
  email: `jane${n}@example.com`,
  phone: `0917000000${n}`,
  address: "1 Main St",
  company: n % 2 ? "Acme" : "Globex",
  ...overrides,
});

let auth: { Authorization: string };

beforeEach(async () => {
  ({ auth } = await loginAsAdmin());
});

describe("visitors CRUD", () => {
  it("creates, reads, updates and deletes a visitor", async () => {
    const created = await request(app).post("/api/visitors").set(auth).send(visitor(1));
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ firstname: "Jane1", fullname: "Jane1 Q. Doe", email: "jane1@example.com" });
    const id = created.body.data.id;
    expect(id).toBeDefined();

    const read = await request(app).get(`/api/visitors/${id}`).set(auth);
    expect(read.status).toBe(200);
    expect(read.body.data.id).toBe(id);

    const updated = await request(app).put(`/api/visitors/${id}`).set(auth).send({ lastname: "Smith" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.lastname).toBe("Smith");
    expect(updated.body.data.fullname).toBe("Jane1 Q. Smith"); // pre-save hook runs on update

    const removed = await request(app).delete(`/api/visitors/${id}`).set(auth);
    expect(removed.status).toBe(200);

    const gone = await request(app).get(`/api/visitors/${id}`).set(auth);
    expect(gone.status).toBe(404);
  });

  it("lists with meta.total, pagination and search", async () => {
    for (let i = 1; i <= 7; i++) {
      await request(app).post("/api/visitors").set(auth).send(visitor(i));
    }

    const page = await request(app).get("/api/visitors?page=2&limit=3").set(auth);
    expect(page.status).toBe(200);
    expect(page.body.data).toHaveLength(3);
    expect(page.body.meta).toEqual({ page: 2, limit: 3, total: 7, totalPages: 3 });

    const search = await request(app).get("/api/visitors?search=globex").set(auth);
    expect(search.body.meta.total).toBe(3);
    expect(search.body.data.every((v: { company: string }) => v.company === "Globex")).toBe(true);
  });

  it("treats search input as text, not a regex", async () => {
    await request(app).post("/api/visitors").set(auth).send(visitor(1));
    const res = await request(app).get(`/api/visitors?search=${encodeURIComponent(".*")}`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(0);
  });

  it("validates the body and strips unknown fields", async () => {
    const bad = await request(app).post("/api/visitors").set(auth).send({ firstname: "" });
    expect(bad.status).toBe(400);
    expect(bad.body.errors.length).toBeGreaterThan(0);

    const created = await request(app)
      .post("/api/visitors")
      .set(auth)
      .send({ ...visitor(2), hostId: "000000000000000000000000", isAdmin: true });
    expect(created.status).toBe(201);
    expect(created.body.data.isAdmin).toBeUndefined();
  });

  it("rejects an invalid sort column and an invalid id", async () => {
    const sort = await request(app).get("/api/visitors?sortColumn=password").set(auth);
    expect(sort.status).toBe(400);
    const id = await request(app).get("/api/visitors/not-an-id").set(auth);
    expect(id.status).toBe(400);
  });

  it("clears an optional field when it is emptied on edit", async () => {
    const created = await request(app).post("/api/visitors").set(auth).send(visitor(3));
    const res = await request(app)
      .put(`/api/visitors/${created.body.data.id}`)
      .set(auth)
      .send({ email: "", phone: "", middlename: "" });
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBeUndefined();
    expect(res.body.data.phone).toBeUndefined();
    expect(res.body.data.fullname).toBe("Jane3 Doe");
    expect(res.body.data.company).toBe("Acme");
  });

  it("allows two visitors with the same email, and visitors with only a name", async () => {
    expect((await request(app).post("/api/visitors").set(auth).send(visitor(1))).status).toBe(201);
    expect((await request(app).post("/api/visitors").set(auth).send(visitor(1))).status).toBe(201);
    const nameOnly = await request(app)
      .post("/api/visitors")
      .set(auth)
      .send({ firstname: "Walk", lastname: "In", email: "", phone: "" });
    expect(nameOnly.status).toBe(201);
    expect(nameOnly.body.data.email).toBeUndefined();
    expect(nameOnly.body.data.siteId).toBeTruthy();
  });

  it("requires authentication and the admin or receptionist role", async () => {
    const anon = await request(app).get("/api/visitors");
    expect(anon.status).toBe(401);

    await createUser({ email: "user@example.com", role: "host" });
    const login = await request(app).post("/api/auth/login").send({ email: "user@example.com", password: PASSWORD });
    const res = await request(app)
      .get("/api/visitors")
      .set("Authorization", `Bearer ${login.body.data.accessToken}`);
    expect(res.status).toBe(403);
  });
});

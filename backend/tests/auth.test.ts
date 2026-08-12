import request from "supertest";
import {
  describe,
  test,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
} from "@jest/globals";
import { app } from "../src/index.js";
import { connectTestDB, closeTestDB, clearTestDB } from "./setup.js";
import { User } from "../src/models/User.js";
import bcrypt from "bcryptjs";

beforeAll(async () => {
  await connectTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

describe("Authentication API", () => {
  const registerPayload = {
    email: "NewUser@example.com",
    password: "securepassword",
    name: "New User",
  };

  test("POST /api/auth/register - success", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send(registerPayload);

    expect(res.status).toBe(201);
    expect(res.body.email).toBe("newuser@example.com"); // normalized
    expect(res.body.name).toBe("New User");
    expect(res.body.is_verified).toBe(false);
    expect(res.body).toHaveProperty("id");

    // Check database
    const user = await User.findOne({ email: "newuser@example.com" });
    expect(user).not.toBeNull();
    expect(await bcrypt.compare("securepassword", user!.hashed_password)).toBe(
      true,
    );
    expect(user!.verification_token).not.toBeNull();
  });

  test("POST /api/auth/register - duplicate email", async () => {
    // Create initial user
    const hashed = await bcrypt.hash("password123", 10);
    const existing = new User({
      email: "newuser@example.com",
      hashed_password: hashed,
      name: "Existing",
    });
    await existing.save();

    const res = await request(app)
      .post("/api/auth/register")
      .send(registerPayload);

    expect(res.status).toBe(400);
    expect(res.body.detail).toBe("Email already registered");
  });

  test("POST /api/auth/login - success", async () => {
    const hashed = await bcrypt.hash("password123", 10);
    const user = new User({
      email: "testuser@example.com",
      hashed_password: hashed,
      name: "Test User",
      is_verified: true,
    });
    await user.save();

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "testuser@example.com", password: "password123" });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("access_token");
    expect(res.body.user.email).toBe("testuser@example.com");

    // Verify cookie was set
    const cookies = res.headers["set-cookie"];
    expect(cookies).toBeDefined();
    expect(cookies[0]).toContain("access_token=");
  });

  test("POST /api/auth/login - invalid credentials", async () => {
    const hashed = await bcrypt.hash("password123", 10);
    const user = new User({
      email: "testuser@example.com",
      hashed_password: hashed,
      name: "Test User",
    });
    await user.save();

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "testuser@example.com", password: "wrongpassword" });

    expect(res.status).toBe(401);
    expect(res.body.detail).toBe("Incorrect email or password");
  });

  test("POST /api/auth/logout", async () => {
    const res = await request(app).post("/api/auth/logout");
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Logged out successfully");

    const cookies = res.headers["set-cookie"];
    expect(cookies).toBeDefined();
    expect(cookies[0]).toContain("access_token=");
    expect(cookies[0]).toMatch(/Expires=Thu, 01 Jan 1970|Max-Age=0/i);
  });

  test("GET /api/auth/me - authenticated", async () => {
    const hashed = await bcrypt.hash("password123", 10);
    const user = new User({
      email: "testuser@example.com",
      hashed_password: hashed,
      name: "Test User",
    });
    await user.save();

    // Log in to get token
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "testuser@example.com", password: "password123" });
    const token = loginRes.body.access_token;

    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.email).toBe("testuser@example.com");
  });

  test("GET /api/auth/me - unauthenticated", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
  });

  test("GET /api/auth/confirm/:token - success", async () => {
    const hashed = await bcrypt.hash("password123", 10);
    const user = new User({
      email: "verify@example.com",
      hashed_password: hashed,
      name: "Verify Me",
      is_verified: false,
      verification_token: "validtoken123",
    });
    await user.save();

    const res = await request(app).get("/api/auth/confirm/validtoken123");
    expect(res.status).toBe(307);
    expect(res.headers.location).toContain("success=true");

    const updatedUser = await User.findOne({ email: "verify@example.com" });
    expect(updatedUser!.is_verified).toBe(true);
    expect(updatedUser!.verification_token).toBeNull();
  });

  test("GET /api/auth/confirm/:token - invalid token", async () => {
    const res = await request(app).get("/api/auth/confirm/nonexistent");
    expect(res.status).toBe(307);
    expect(res.headers.location).toContain("success=false");
  });

  test("PUT /api/auth/profile - update name", async () => {
    const hashed = await bcrypt.hash("password123", 10);
    const user = new User({
      email: "testuser@example.com",
      hashed_password: hashed,
      name: "Old Name",
    });
    await user.save();

    // Log in
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "testuser@example.com", password: "password123" });
    const token = loginRes.body.access_token;

    const res = await request(app)
      .put("/api/auth/profile")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Updated Name" });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Updated Name");

    const updatedUser = await User.findOne({ id: user.id });
    expect(updatedUser!.name).toBe("Updated Name");
  });

  test("PUT /api/auth/profile - update email triggers verification", async () => {
    const hashed = await bcrypt.hash("password123", 10);
    const user = new User({
      email: "testuser@example.com",
      hashed_password: hashed,
      name: "Test User",
    });
    await user.save();

    // Log in
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "testuser@example.com", password: "password123" });
    const token = loginRes.body.access_token;

    const res = await request(app)
      .put("/api/auth/profile")
      .set("Authorization", `Bearer ${token}`)
      .send({ email: "newemail@example.com" });

    expect(res.status).toBe(200);

    const updatedUser = await User.findOne({ id: user.id });
    expect(updatedUser!.email).toBe("testuser@example.com"); // shouldn't change yet
    expect(updatedUser!.pending_email).toBe("newemail@example.com");
    expect(updatedUser!.verification_token).toBeDefined();
  });
});

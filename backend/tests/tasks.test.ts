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
import { User, IUser } from "../src/models/User.js";
import { Task, ITask } from "../src/models/Task.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { settings } from "../src/config/index.js";

let testUser: IUser;
let testToken: string;

let otherUser: IUser;

let publicTask: ITask;
let userTask: ITask;
let otherUserTask: ITask;

beforeAll(async () => {
  await connectTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

beforeEach(async () => {
  await clearTestDB();

  // Create test user
  const hashed = await bcrypt.hash("password123", 10);
  testUser = new User({
    email: "testuser@example.com",
    hashed_password: hashed,
    name: "Test User",
    is_verified: true,
  });
  await testUser.save();
  testToken = jwt.sign({ sub: String(testUser.id) }, settings.jwtSecretKey);

  // Create other user
  otherUser = new User({
    email: "otheruser@example.com",
    hashed_password: hashed,
    name: "Other User",
    is_verified: true,
  });
  await otherUser.save();

  // Create public task
  publicTask = new Task({
    title: "Public Guest Task",
    description: "Available to anyone",
    priority: 3,
    user_id: null,
  });
  await publicTask.save();

  // Create user task
  userTask = new Task({
    title: "Test User Private Task",
    description: "Private to test_user",
    priority: 8,
    user_id: testUser.id,
  });
  await userTask.save();

  // Create other user task
  otherUserTask = new Task({
    title: "Other User Private Task",
    description: "Private to other_user",
    priority: 5,
    user_id: otherUser.id,
  });
  await otherUserTask.save();
});

describe("Tasks API", () => {
  test("GET /tasks - guest", async () => {
    const res = await request(app).get("/tasks");
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].id).toBe(publicTask.id);
    expect(res.body[0].title).toBe("Public Guest Task");
  });

  test("GET /tasks - authenticated", async () => {
    const res = await request(app)
      .get("/tasks")
      .set("Authorization", `Bearer ${testToken}`);

    expect(res.status).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].id).toBe(userTask.id);
    expect(res.body[0].title).toBe("Test User Private Task");
  });

  test("GET /tasks/:id - guest success", async () => {
    const res = await request(app).get(`/tasks/${publicTask.id}`);
    expect(res.status).toBe(200);
    expect(res.body.title).toBe("Public Guest Task");
  });

  test("GET /tasks/:id - private owner success", async () => {
    const res = await request(app)
      .get(`/tasks/${userTask.id}`)
      .set("Authorization", `Bearer ${testToken}`);
    expect(res.status).toBe(200);
    expect(res.body.title).toBe("Test User Private Task");
  });

  test("GET /tasks/:id - forbidden for guest", async () => {
    const res = await request(app).get(`/tasks/${userTask.id}`);
    expect(res.status).toBe(403);
    expect(res.body.detail).toBe("Not authorized to access this task");
  });

  test("GET /tasks/:id - forbidden for other user", async () => {
    const res = await request(app)
      .get(`/tasks/${otherUserTask.id}`)
      .set("Authorization", `Bearer ${testToken}`);
    expect(res.status).toBe(403);
    expect(res.body.detail).toBe("Not authorized to access this task");
  });

  test("POST /tasks - guest", async () => {
    const payload = {
      title: "New Guest Task",
      description: "Created by a guest",
      priority: 4,
    };
    const res = await request(app).post("/tasks").send(payload);
    expect(res.status).toBe(201);
    expect(res.body.title).toBe("New Guest Task");

    const task = await Task.findOne({ id: res.body.id });
    expect(task).not.toBeNull();
    expect(task!.user_id).toBeNull();
  });

  test("POST /tasks - authenticated", async () => {
    const payload = {
      title: "New User Task",
      description: "Created by logged in user",
      priority: 9,
    };
    const res = await request(app)
      .post("/tasks")
      .set("Authorization", `Bearer ${testToken}`)
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body.title).toBe("New User Task");

    const task = await Task.findOne({ id: res.body.id });
    expect(task).not.toBeNull();
    expect(task!.user_id).toBe(testUser.id);
  });

  test("PATCH /tasks/:id - success", async () => {
    const payload = {
      title: "Updated Private Task Title",
      priority: 2,
    };
    const res = await request(app)
      .patch(`/tasks/${userTask.id}`)
      .set("Authorization", `Bearer ${testToken}`)
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body.title).toBe("Updated Private Task Title");

    const task = await Task.findOne({ id: userTask.id });
    expect(task!.title).toBe("Updated Private Task Title");
    expect(task!.priority).toBe(2);
  });

  test("PATCH /tasks/:id - completed logic", async () => {
    userTask.is_urgent = true;
    await userTask.save();

    const res = await request(app)
      .patch(`/tasks/${userTask.id}`)
      .set("Authorization", `Bearer ${testToken}`)
      .send({ is_done: true });

    expect(res.status).toBe(200);
    expect(res.body.is_done).toBe(true);
    expect(res.body.is_urgent).toBe(false);
    expect(res.body.completed_at).not.toBeNull();

    const task = await Task.findOne({ id: userTask.id });
    expect(task!.is_done).toBe(true);
    expect(task!.is_urgent).toBe(false);
    expect(task!.completed_at).not.toBeNull();
  });

  test("PATCH /tasks/:id - forbidden", async () => {
    const res = await request(app)
      .patch(`/tasks/${otherUserTask.id}`)
      .set("Authorization", `Bearer ${testToken}`)
      .send({ title: "Attempt Hack" });
    expect(res.status).toBe(403);
  });

  test("DELETE /tasks/:id - success", async () => {
    const res = await request(app)
      .delete(`/tasks/${userTask.id}`)
      .set("Authorization", `Bearer ${testToken}`);
    expect(res.status).toBe(204);

    const task = await Task.findOne({ id: userTask.id });
    expect(task).toBeNull();
  });

  test("DELETE /tasks/:id - forbidden", async () => {
    const res = await request(app)
      .delete(`/tasks/${otherUserTask.id}`)
      .set("Authorization", `Bearer ${testToken}`);
    expect(res.status).toBe(403);
  });

  test("POST /tasks - invalid priority low", async () => {
    const res = await request(app)
      .post("/tasks")
      .send({ title: "Low priority", priority: 0 });
    expect(res.status).toBe(422);
  });

  test("POST /tasks - invalid priority high", async () => {
    const res = await request(app)
      .post("/tasks")
      .send({ title: "High priority", priority: 11 });
    expect(res.status).toBe(422);
  });

  test("POST /tasks - invalid deadline past", async () => {
    const pastTime = new Date(Date.now() - 3600000).toISOString();
    const res = await request(app)
      .post("/tasks")
      .send({ title: "Past task", deadline: pastTime });
    expect(res.status).toBe(422);
  });

  test("POST /tasks - invalid deadline no timezone", async () => {
    const naiveFutureTime = "2027-10-12T14:15:13"; // no 'Z' or offset
    const res = await request(app)
      .post("/tasks")
      .send({ title: "Naive deadline", deadline: naiveFutureTime });
    expect(res.status).toBe(422);
  });

  test("GET /tasks/stats", async () => {
    // Delete all tasks for testUser first to have clean stats
    await Task.deleteMany({ user_id: testUser.id });

    // Seed tasks
    await new Task({ title: "T1", is_done: true, user_id: testUser.id }).save();
    await new Task({
      title: "T2",
      is_done: false,
      is_urgent: false,
      user_id: testUser.id,
    }).save();
    await new Task({
      title: "T3",
      is_done: false,
      is_urgent: true,
      user_id: testUser.id,
    }).save();

    const res = await request(app)
      .get("/tasks/stats")
      .set("Authorization", `Bearer ${testToken}`);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.done).toBe(1);
    expect(res.body.undone).toBe(2);
    expect(res.body.urgent).toBe(1);
  });
});

import { Router, Request, Response } from "express";
import { Task, ITask } from "../models/Task.js";
import { getOptionalCurrentUser } from "../middleware/auth.js";

const router = Router();

// Validation Helper
function validateTaskInput(body: any, isUpdate = false) {
  const errors: string[] = [];

  // Check title
  if (
    !isUpdate &&
    (!body.title || typeof body.title !== "string" || !body.title.trim())
  ) {
    errors.push("Title must not be blank");
  } else if (isUpdate && body.title !== undefined) {
    if (
      body.title === null ||
      typeof body.title !== "string" ||
      !body.title.trim()
    ) {
      errors.push("Title must not be blank");
    }
  }

  // Check priority
  const priority = body.priority;
  if (priority !== undefined && priority !== null) {
    const num = Number(priority);
    if (isNaN(num) || num < 1 || num > 10) {
      errors.push("Priority must be between 1 and 10");
    }
  }

  // Check deadline
  if (body.deadline !== undefined && body.deadline !== null) {
    const deadlineStr = String(body.deadline);
    // Check if timezone is present (ends with Z or +/-offset like +02:00, -0500, etc.)
    const hasTimezone = /Z|[+-]\d{2}:?\d{2}$/.test(deadlineStr);
    if (!hasTimezone) {
      errors.push("Deadline must include timezone information");
    }

    const dateVal = new Date(deadlineStr);
    if (isNaN(dateVal.getTime())) {
      errors.push("Invalid deadline date format");
    } else if (dateVal <= new Date()) {
      errors.push("Deadline must be in the future");
    }
  }

  return errors;
}

// Sorting Helper
function sortTasks(tasks: ITask[], sort: string): ITask[] {
  return tasks.sort((a, b) => {
    // 1. Sort by is_done ascending (undone first)
    if (a.is_done !== b.is_done) {
      return a.is_done ? 1 : -1;
    }

    // 2. Secondary sorting
    if (sort === "created_desc") {
      return b.created_at.getTime() - a.created_at.getTime();
    }
    if (sort === "created_asc") {
      return a.created_at.getTime() - b.created_at.getTime();
    }
    if (sort === "priority_asc") {
      if (a.priority !== b.priority) {
        return a.priority - b.priority;
      }
      return b.created_at.getTime() - a.created_at.getTime();
    }
    if (sort === "priority_desc") {
      if (a.priority !== b.priority) {
        return b.priority - a.priority;
      }
      return b.created_at.getTime() - a.created_at.getTime();
    }
    if (sort === "deadline_asc") {
      if (!a.deadline && !b.deadline) {
        return b.created_at.getTime() - a.created_at.getTime();
      }
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      if (a.deadline.getTime() !== b.deadline.getTime()) {
        return a.deadline.getTime() - b.deadline.getTime();
      }
      return b.created_at.getTime() - a.created_at.getTime();
    }
    if (sort === "deadline_desc") {
      if (!a.deadline && !b.deadline) {
        return b.created_at.getTime() - a.created_at.getTime();
      }
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      if (a.deadline.getTime() !== b.deadline.getTime()) {
        return b.deadline.getTime() - a.deadline.getTime();
      }
      return b.created_at.getTime() - a.created_at.getTime();
    }

    return b.created_at.getTime() - a.created_at.getTime();
  });
}

// Task Response Formatter
function formatTaskResponse(task: ITask) {
  return {
    id: task.id,
    user_id: task.user_id,
    title: task.title,
    description: task.description || null,
    is_done: task.is_done,
    priority: task.priority,
    is_urgent: task.is_urgent,
    completed_at: task.completed_at ? task.completed_at.toISOString() : null,
    deadline: task.deadline ? task.deadline.toISOString() : null,
    created_at: task.created_at.toISOString(),
    updated_at: task.updated_at.toISOString(),
  };
}

// Routes

// 1. GET /tasks
router.get("/", getOptionalCurrentUser, async (req: Request, res: Response) => {
  try {
    const search = req.query.search as string | undefined;
    const taskStatus = (req.query.status || "all") as string;
    const sort = (req.query.sort || "created_desc") as string;

    const query: any = {};

    // Scoping tasks based on auth status (private vs public demo)
    if (req.user) {
      query.user_id = req.user.id;
    } else {
      query.user_id = null;
    }

    // Search query
    if (search && search.trim()) {
      const escapedSearch = search
        .trim()
        .replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
      query.$or = [
        { title: { $regex: escapedSearch, $options: "i" } },
        { description: { $regex: escapedSearch, $options: "i" } },
      ];
    }

    // Status filter
    if (taskStatus === "done") {
      query.is_done = true;
    } else if (taskStatus === "undone") {
      query.is_done = false;
    } else if (taskStatus === "urgent") {
      query.is_urgent = true;
      query.is_done = false;
    }

    const tasks = await Task.find(query);
    const sorted = sortTasks(tasks, sort);

    return res.json(sorted.map(formatTaskResponse));
  } catch (error) {
    console.error("List tasks error:", error);
    return res.status(500).json({ detail: "Internal server error" });
  }
});

// 2. POST /tasks
router.post(
  "/",
  getOptionalCurrentUser,
  async (req: Request, res: Response) => {
    try {
      const errors = validateTaskInput(req.body);
      if (errors.length > 0) {
        return res.status(422).json({ detail: errors.join(", ") });
      }

      const userId = req.user ? req.user.id : null;
      const { title, description, priority, is_urgent, deadline } = req.body;

      const task = new Task({
        user_id: userId,
        title: title.trim(),
        description:
          description !== undefined
            ? description
              ? String(description).trim()
              : null
            : null,
        priority: priority !== undefined ? Number(priority) : 5,
        is_urgent: !!is_urgent,
        deadline: deadline ? new Date(deadline) : null,
      });

      await task.save();

      return res.status(201).json(formatTaskResponse(task));
    } catch (error) {
      console.error("Create task error:", error);
      return res.status(500).json({ detail: "Internal server error" });
    }
  },
);

// 3. GET /tasks/stats
router.get(
  "/stats",
  getOptionalCurrentUser,
  async (req: Request, res: Response) => {
    try {
      const userId = req.user ? req.user.id : null;

      const total = await Task.countDocuments({ user_id: userId });
      const done = await Task.countDocuments({
        user_id: userId,
        is_done: true,
      });
      const undone = await Task.countDocuments({
        user_id: userId,
        is_done: false,
      });
      const urgent = await Task.countDocuments({
        user_id: userId,
        is_urgent: true,
        is_done: false,
      });

      return res.json({ total, done, undone, urgent });
    } catch (error) {
      console.error("Task stats error:", error);
      return res.status(500).json({ detail: "Internal server error" });
    }
  },
);

// 4. GET /tasks/:id
router.get(
  "/:id",
  getOptionalCurrentUser,
  async (req: Request, res: Response) => {
    try {
      const taskId = parseInt(req.params.id, 10);
      if (isNaN(taskId)) {
        return res.status(404).json({ detail: "Task not found" });
      }

      const task = await Task.findOne({ id: taskId });
      if (!task) {
        return res.status(404).json({ detail: "Task not found" });
      }

      // Authorization check
      const expectedUserId = req.user ? req.user.id : null;
      if (task.user_id !== expectedUserId) {
        return res
          .status(403)
          .json({ detail: "Not authorized to access this task" });
      }

      return res.json(formatTaskResponse(task));
    } catch (error) {
      console.error("Get task error:", error);
      return res.status(500).json({ detail: "Internal server error" });
    }
  },
);

// 5. PATCH /tasks/:id
router.patch(
  "/:id",
  getOptionalCurrentUser,
  async (req: Request, res: Response) => {
    try {
      const taskId = parseInt(req.params.id, 10);
      if (isNaN(taskId)) {
        return res.status(404).json({ detail: "Task not found" });
      }

      const task = await Task.findOne({ id: taskId });
      if (!task) {
        return res.status(404).json({ detail: "Task not found" });
      }

      // Authorization check
      const expectedUserId = req.user ? req.user.id : null;
      if (task.user_id !== expectedUserId) {
        return res
          .status(403)
          .json({ detail: "Not authorized to access this task" });
      }

      const errors = validateTaskInput(req.body, true);
      if (errors.length > 0) {
        return res.status(422).json({ detail: errors.join(", ") });
      }

      const { title, description, is_done, priority, is_urgent, deadline } =
        req.body;

      if (title !== undefined) {
        task.title = String(title).trim();
      }
      if (description !== undefined) {
        task.description = description ? String(description).trim() : null;
      }
      if (priority !== undefined) {
        task.priority = Number(priority);
      }
      if (is_urgent !== undefined) {
        task.is_urgent = !!is_urgent;
      }
      if (deadline !== undefined) {
        task.deadline = deadline ? new Date(deadline) : null;
      }

      // Handle is_done completion logic
      if (is_done !== undefined) {
        const newIsDone = !!is_done;
        if (newIsDone && !task.is_done) {
          task.is_done = true;
          task.completed_at = new Date();
          // A completed task should no longer be urgent
          task.is_urgent = false;
        } else if (!newIsDone && task.is_done) {
          task.is_done = false;
          task.completed_at = null;
        }
      }

      await task.save();

      return res.json(formatTaskResponse(task));
    } catch (error) {
      console.error("Update task error:", error);
      return res.status(500).json({ detail: "Internal server error" });
    }
  },
);

// 6. DELETE /tasks/:id
router.delete(
  "/:id",
  getOptionalCurrentUser,
  async (req: Request, res: Response) => {
    try {
      const taskId = parseInt(req.params.id, 10);
      if (isNaN(taskId)) {
        return res.status(404).json({ detail: "Task not found" });
      }

      const task = await Task.findOne({ id: taskId });
      if (!task) {
        return res.status(404).json({ detail: "Task not found" });
      }

      // Authorization check
      const expectedUserId = req.user ? req.user.id : null;
      if (task.user_id !== expectedUserId) {
        return res
          .status(403)
          .json({ detail: "Not authorized to access this task" });
      }

      await Task.deleteOne({ id: taskId });

      return res.status(204).send();
    } catch (error) {
      console.error("Delete task error:", error);
      return res.status(500).json({ detail: "Internal server error" });
    }
  },
);

export default router;

import { connectDB, disconnectDB } from "../config/db.js";
import { Task } from "../models/Task.js";

async function main() {
  await connectDB();
  try {
    console.log("Clearing existing guest tasks...");
    await Task.deleteMany({ user_id: null });

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);

    console.log("Seeding guest tasks...");
    const tasks = [
      {
        user_id: null,
        title: "Welcome to your Guest Space! 🌟",
        description:
          "Create, complete, or delete public tasks right here to test the interface. Sign up for a private verified account to lock down your own dedicated workspace.",
        priority: 10,
        is_urgent: true,
        is_done: false,
      },
      {
        user_id: null,
        title: "Try out Markdown descriptions 📝",
        description:
          "Tasks support rich text descriptions. You can use markdown to write beautiful formatted notes with **bold text**, *italics*, and lists.",
        priority: 7,
        is_urgent: false,
        is_done: false,
      },
      {
        user_id: null,
        title: "Filter & Sort Tasks 📊",
        description:
          "Use the filter buttons above to filter by status (All, Active, Completed, Urgent) and sort by Priority, Creation Date, or Deadline.",
        priority: 4,
        is_urgent: false,
        is_done: false,
      },
      {
        user_id: null,
        title: "Set Deadlines ⏰",
        description:
          "Keep track of your deadlines by selecting dates. Tasks close to or past their deadlines will stand out.",
        priority: 5,
        is_urgent: false,
        is_done: false,
        deadline: futureDate,
      },
    ];

    for (const t of tasks) {
      const task = new Task(t);
      await task.save();
    }

    console.log("Successfully seeded public guest tasks!");
  } catch (error) {
    console.error("Error during seeding:", error);
  } finally {
    await disconnectDB();
  }
}

main();

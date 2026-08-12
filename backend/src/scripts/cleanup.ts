import { connectDB, disconnectDB } from "../config/db.js";
import { User } from "../models/User.js";
import { Task } from "../models/Task.js";
import { Counter } from "../models/Counter.js";

async function main() {
  await connectDB();
  try {
    const users = await User.find({});
    console.log(`Found ${users.length} users in the local database:`);
    for (const u of users) {
      console.log(
        `- ID: ${u.id}, Email: ${u.email}, Verified: ${u.is_verified}`,
      );
    }

    if (users.length === 0) {
      console.log("No users to delete.");
    } else {
      console.log("\nDeleting all users...");
      const userRes = await User.deleteMany({});
      console.log(`Successfully deleted ${userRes.deletedCount} users.`);
    }

    console.log("Deleting all tasks...");
    const taskRes = await Task.deleteMany({});
    console.log(`Successfully deleted ${taskRes.deletedCount} tasks.`);

    console.log("Resetting counters...");
    await Counter.deleteMany({});
    console.log("Successfully reset sequence counters.");
  } catch (error) {
    console.error("Error during cleanup:", error);
  } finally {
    await disconnectDB();
  }
}

main();

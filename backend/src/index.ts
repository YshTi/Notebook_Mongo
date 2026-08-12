import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import swaggerUi from "swagger-ui-express";
import { settings } from "./config/index.js";
import { connectDB } from "./config/db.js";
import authRouter from "./routes/auth.js";
import tasksRouter from "./routes/tasks.js";
import { swaggerDocument } from "./config/swagger.js";

const app = express();

// Middlewares
const allowedOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  settings.frontendUrl.replace(/\/$/, ""),
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ""))) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use(cookieParser());
app.use(express.json());

// Routes
app.use("/api/auth", authRouter);
app.use("/tasks", tasksRouter);

// API Documentation
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Root
app.get("/", (req, res) => {
  res.json({ message: "TODO API is running" });
});

// Health Check
app.get("/health", (req, res) => {
  res.json({ status: "healthy" });
});

// Export app for testing
export { app };

if (process.env.NODE_ENV !== "test") {
  connectDB().then(() => {
    app.listen(settings.port, () => {
      console.log(`Server running on port ${settings.port}`);
    });
  });
}

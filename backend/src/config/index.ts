import dotenv from "dotenv";
import path from "path";

// Load env variables
dotenv.config();

export const settings = {
  databaseUrl:
    process.env.MONGODB_URI ||
    process.env.DATABASE_URL ||
    "mongodb://localhost:27017/notebook",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
  backendUrl: process.env.BACKEND_URL || "http://localhost:8000",
  brevoApiKey: process.env.BREVO_API_KEY || null,
  brevoSenderEmail: process.env.BREVO_SENDER_EMAIL || null,
  jwtSecretKey:
    process.env.JWT_SECRET_KEY ||
    "supersecret_default_jwt_key_1234567890_change_me",
  port: parseInt(process.env.PORT || "8000", 10),
};

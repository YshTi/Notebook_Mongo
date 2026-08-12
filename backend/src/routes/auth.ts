import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { settings } from "../config/index.js";
import { User, IUser } from "../models/User.js";
import { sendVerificationEmail } from "../services/email.js";
import { getCurrentUser } from "../middleware/auth.js";

const router = Router();

// Helper Functions
async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

function createAccessToken(data: { sub: string }): string {
  return jwt.sign(data, settings.jwtSecretKey, { expiresIn: "7d" });
}

function generateVerificationToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

// User Response Helper
function formatUserResponse(user: IUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    is_verified: user.is_verified,
    created_at: user.created_at.toISOString(),
  };
}

// Routes

// 1. POST /register
router.post("/register", async (req: Request, res: Response) => {
  try {
    const { email, password, name } = req.body;

    // Validate email
    if (!email || typeof email !== "string" || !email.includes("@")) {
      return res.status(422).json({ detail: "Invalid email format" });
    }

    // Validate password
    if (!password || typeof password !== "string" || password.length < 6) {
      return res
        .status(422)
        .json({ detail: "Password must be at least 6 characters" });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check if email already exists
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ detail: "Email already registered" });
    }

    const hashedPassword = await hashPassword(password);
    const verificationToken = generateVerificationToken();

    const newUser = new User({
      email: normalizedEmail,
      hashed_password: hashedPassword,
      name: name ? String(name).trim() : null,
      is_verified: false,
      verification_token: verificationToken,
    });

    await newUser.save();

    // Dispatch email asynchronously
    sendVerificationEmail(
      newUser.email,
      newUser.name || null,
      verificationToken,
    ).catch((err) => {
      console.error("Asynchronous email dispatch failed:", err);
    });

    return res.status(201).json(formatUserResponse(newUser));
  } catch (error: any) {
    console.error("Registration error:", error);
    return res.status(500).json({ detail: "Internal server error" });
  }
});

// 2. POST /login
router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ detail: "Email and password are required" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (
      !user ||
      !(await verifyPassword(String(password), user.hashed_password))
    ) {
      return res.status(401).json({ detail: "Incorrect email or password" });
    }

    const token = createAccessToken({ sub: String(user.id) });

    // Set cookie
    res.cookie("access_token", token, {
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      sameSite: "lax",
      secure: false, // Set to true in prod if using HTTPS
    });

    return res.json({
      access_token: token,
      token_type: "bearer",
      user: formatUserResponse(user),
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ detail: "Internal server error" });
  }
});

// 3. POST /logout
router.post("/logout", async (req: Request, res: Response) => {
  res.clearCookie("access_token", { sameSite: "lax" });
  return res.json({ message: "Logged out successfully" });
});

// 4. GET /me
router.get("/me", getCurrentUser, (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ detail: "Not authenticated" });
  }
  return res.json(formatUserResponse(req.user));
});

// 5. GET /confirm/:token
router.get("/confirm/:token", async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const user = await User.findOne({ verification_token: token });

    if (!user) {
      return res.redirect(307, `${settings.frontendUrl}/confirm?success=false`);
    }

    if (user.pending_email) {
      user.email = user.pending_email;
      user.pending_email = null;
    }

    user.is_verified = true;
    user.verification_token = null;

    await user.save();

    return res.redirect(307, `${settings.frontendUrl}/confirm?success=true`);
  } catch (error) {
    console.error("Confirmation error:", error);
    return res.redirect(307, `${settings.frontendUrl}/confirm?success=false`);
  }
});

// 6. PUT /profile
router.put("/profile", getCurrentUser, async (req: Request, res: Response) => {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ detail: "Not authenticated" });
    }

    const { email, name, password } = req.body;

    if (name !== undefined) {
      user.name = name ? String(name).trim() : null;
    }

    if (password !== undefined && String(password).trim()) {
      if (String(password).length < 6) {
        return res
          .status(422)
          .json({ detail: "Password must be at least 6 characters" });
      }
      user.hashed_password = await hashPassword(String(password));
    }

    if (email !== undefined) {
      const normalizedEmail = String(email).trim().toLowerCase();
      if (!normalizedEmail.includes("@")) {
        return res.status(422).json({ detail: "Invalid email format" });
      }

      if (normalizedEmail !== user.email) {
        // Check if email is already taken by someone else as email or pending_email
        const existing = await User.findOne({
          $or: [{ email: normalizedEmail }, { pending_email: normalizedEmail }],
          _id: { $ne: user._id },
        });

        if (existing) {
          return res.status(400).json({ detail: "Email already in use" });
        }

        user.pending_email = normalizedEmail;
        const newToken = generateVerificationToken();
        user.verification_token = newToken;

        sendVerificationEmail(
          normalizedEmail,
          user.name || null,
          newToken,
        ).catch((err) => {
          console.error("Asynchronous email dispatch failed:", err);
        });
      }
    }

    await user.save();

    return res.json(formatUserResponse(user));
  } catch (error: any) {
    console.error("Profile update error:", error);
    return res.status(500).json({ detail: "Internal server error" });
  }
});

export default router;

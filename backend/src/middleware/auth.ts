import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { settings } from "../config/index.js";
import { User, IUser } from "../models/User.js";

// Extend Request type to include user and token
declare global {
  namespace Express {
    interface Request {
      user?: IUser | null;
      token?: string;
    }
  }
}

export async function getOptionalCurrentUser(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  let token: string | undefined;

  // 1. Check HttpOnly cookie
  if (req.cookies && req.cookies.access_token) {
    token = req.cookies.access_token;
  }

  // 2. Check Authorization header
  const authHeader = req.headers.authorization;
  if (!token && authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7);
  }

  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, settings.jwtSecretKey) as {
      sub?: string;
    };
    if (!decoded.sub) {
      req.user = null;
      return next();
    }

    const userId = parseInt(decoded.sub, 10);
    if (isNaN(userId)) {
      req.user = null;
      return next();
    }

    const user = await User.findOne({ id: userId });
    req.user = user || null;
    req.token = token;
    next();
  } catch (error) {
    req.user = null;
    next();
  }
}

export async function getCurrentUser(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (req.user === undefined) {
    await new Promise<void>((resolve) => {
      getOptionalCurrentUser(req, res, () => resolve());
    });
  }

  if (!req.user) {
    return res.status(401).json({ detail: "Not authenticated" });
  }
  next();
}

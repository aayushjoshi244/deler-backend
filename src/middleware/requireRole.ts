import type { NextFunction, Request, Response } from "express";
import type { AppRole } from "../types/auth.js";

export function requireRole(...roles: AppRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;

    if (!user) {
      return res.status(401).json({
        ok: false,
        message: "Unauthorized"
      });
    }

    if (!roles.includes(user.role)) {
      return res.status(403).json({
        ok: false,
        message: "Forbidden"
      });
    }

    return next();
  };
}
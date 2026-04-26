import { Request, Response, NextFunction } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    if (!user || !user.uid) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }
    const adminDoc = await adminDb.collection("admins").doc(user.uid).get();
    if (!adminDoc.exists || adminDoc.data()?.active !== true) {
      return res.status(403).json({ ok: false, message: "Admin access required" });
    }
    next();
  } catch (error) {
    console.error("requireAdmin error:", error);
    return res.status(500).json({ ok: false, message: "Internal server error" });
  }
}
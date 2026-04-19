import type { Request, Response } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";

export async function getMe(req: Request, res: Response) {
  if (!req.user) {
    return res.status(401).json({
      ok: false,
      message: "Unauthorized",
    });
  }

  return res.json({
    ok: true,
    data: req.user,
  });
}

export async function registerFcmToken(req: Request, res: Response) {
  console.log("🔥 /auth/fcm-token called with body:", req.body);
  const { token } = req.body;
  if (!token) {
    console.log("❌ Missing token");
    return res.status(400).json({ ok: false, message: "Missing token" });
  }

  const uid = (req.user as any).uid; // from requireAuth middleware
  console.log(`✅ Token for user ${uid}: ${token}`);
  const tokenRef = adminDb
    .collection("users")
    .doc(uid)
    .collection("fcmTokens")
    .doc(token);
  await tokenRef.set({ token, createdAt: Date.now() });
  return res.json({ ok: true });
}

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

  const uid = (req.user as any).uid;
  console.log(`✅ Token for user ${uid}: ${token}`);
  const tokenRef = adminDb
    .collection("users")
    .doc(uid)
    .collection("fcmTokens")
    .doc(token);
  try {
    await tokenRef.set({ token, createdAt: Date.now() });
    console.log(`✅ Token saved to Firestore for user ${uid}`);
    return res.json({ ok: true });
  } catch (err) {
    console.error(`❌ Failed to save token for user ${uid}:`, err);
    return res.status(500).json({ ok: false, message: "Failed to save token" });
  }
}
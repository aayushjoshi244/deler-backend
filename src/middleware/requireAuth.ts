import type { NextFunction, Request, Response } from "express";
import { adminAuth, adminDb } from "../lib/firebaseAdmin.js";

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({
      ok: false,
      message: "Missing or invalid Authorization header",
    });
  }

  const token = authHeader.split(" ")[1];
  if (!token) {
    return res.status(401).json({
      ok: false,
      message: "Missing or invalid Authorization header",
    });
  }

  try {
    // Verify Firebase ID token
    const decodedToken = await adminAuth.verifyIdToken(token);
    const uid = decodedToken.uid;

    // Ensure user document exists in Firestore (create if missing)
    const userRef = adminDb.collection("users").doc(uid);
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
      // First time user – create profile from Firebase Auth data
      const userRecord = await adminAuth.getUser(uid);
      await userRef.set({
        uid,
        email: userRecord.email || "",
        name: userRecord.displayName || "",
        phone: userRecord.phoneNumber || "",
        photoUrl: userRecord.photoURL || "",
        role: "buyer", // default role
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }

    // Attach user info to request
    (req as any).user = {
      uid: decodedToken.uid,
      email: decodedToken.email,
      role: "buyer", // you can later fetch role from user document if needed
    };

    next();
  } catch (error) {
    console.error("Token verification failed:", error);
    return res.status(401).json({
      ok: false,
      message: "Invalid or expired token",
    });
  }
}
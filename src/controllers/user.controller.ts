import { Request, Response } from "express";
import { adminDb, adminAuth } from "../lib/firebaseAdmin.js";

// GET /user/profile
export async function getUserProfile(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const userDoc = await adminDb.collection("users").doc(uid).get();

    if (!userDoc.exists) {
      // Create default profile if not exists
      const userRecord = await adminAuth.getUser(uid);
      const newProfile = {
        uid,
        email: userRecord.email || "",
        name: userRecord.displayName || "",
        phone: userRecord.phoneNumber || "",
        photoUrl: userRecord.photoURL || "",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await adminDb.collection("users").doc(uid).set(newProfile);
      return res.json({ ok: true, data: newProfile });
    }

    return res.json({ ok: true, data: userDoc.data() });
  } catch (error) {
    console.error("Get user profile error:", error);
    return res.status(500).json({ ok: false, message: "Failed to get profile" });
  }
}

// PUT /user/profile
export async function updateUserProfile(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { name, phone } = req.body;

    const updates: any = {};
    if (name !== undefined) updates.name = name;
    if (phone !== undefined) updates.phone = phone;
    updates.updatedAt = Date.now();

    await adminDb.collection("users").doc(uid).update(updates);

    // Also update Firebase Auth displayName if name changed
    if (name) {
      await adminAuth.updateUser(uid, { displayName: name });
    }

    return res.json({ ok: true, message: "Profile updated" });
  } catch (error) {
    console.error("Update user profile error:", error);
    return res.status(500).json({ ok: false, message: "Failed to update profile" });
  }
}

// PATCH /user/profile/photo
export async function updateProfilePhoto(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { photoUrl } = req.body;
    if (!photoUrl) {
      return res.status(400).json({ ok: false, message: "photoUrl required" });
    }
    await adminDb.collection("users").doc(uid).update({
      "profile.photoUrl": photoUrl,
      updatedAt: Date.now()
    });
    return res.json({ ok: true, message: "Photo updated" });
  } catch (error) {
    console.error("Update photo error:", error);
    return res.status(500).json({ ok: false, message: "Failed to update photo" });
  }
}
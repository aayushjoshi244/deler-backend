import { Request, Response } from "express";
import { adminDb, adminAuth } from "../lib/firebaseAdmin.js";
import { deleteImage, extractPublicIdFromUrl } from '../services/cloudinaryService.js';

// DELETE /user/profile/photo
export async function deleteProfilePhoto(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const userDoc = await adminDb.collection("users").doc(uid).get();
    const currentPhotoUrl = userDoc.data()?.profile?.photoUrl;

    if (currentPhotoUrl) {
      const publicId = extractPublicIdFromUrl(currentPhotoUrl);
      if (publicId) {
        await deleteImage(publicId);
      }
      // Remove photoUrl from Firestore
      await adminDb.collection("users").doc(uid).update({
        "profile.photoUrl": null,
        updatedAt: Date.now(),
      });
    }

    return res.json({ ok: true, message: "Profile photo deleted" });
  } catch (error) {
    console.error("Delete profile photo error:", error);
    return res.status(500).json({ ok: false, message: "Failed to delete photo" });
  }
}

// GET /user/profile
export async function getUserProfile(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const userDoc = await adminDb.collection("users").doc(uid).get();

    // Get email from Firebase Auth if not in Firestore
    const userRecord = await adminAuth.getUser(uid);
    const email = userRecord.email || "";

    if (!userDoc.exists) {
      // Create default profile
      const newProfile = {
        uid,
        email: email,
        profile: {
          name: userRecord.displayName || "",
          phone: userRecord.phoneNumber || "",
          photoUrl: userRecord.photoURL || "",
        },
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await adminDb.collection("users").doc(uid).set(newProfile);
      return res.json({
        ok: true,
        data: {
          uid,
          email: email,
          name: newProfile.profile.name,
          phone: newProfile.profile.phone,
          photoUrl: newProfile.profile.photoUrl,
        },
      });
    }

    const userData = userDoc.data()!;
    const profile = userData.profile || {};

    return res.json({
      ok: true,
      data: {
        uid: userData.uid || uid,
        email: userData.email || email,  // fallback to Auth email
        name: profile.name || "",
        phone: profile.phone || "",
        photoUrl: profile.photoUrl || "",
      },
    });
  } catch (error) {
    console.error("Get user profile error:", error);
    return res.status(500).json({ ok: false, message: "Failed to get profile" });
  }
}

// PUT /user/profile
// Update user profile
export async function updateUserProfile(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { name, phone } = req.body;
    const updates: any = {};
    if (name !== undefined) updates["profile.name"] = name;
    if (phone !== undefined) updates["profile.phone"] = phone;
    updates.updatedAt = Date.now();
    await adminDb.collection("users").doc(uid).update(updates);
    // Also update Firebase Auth displayName if name changed
    if (name) await adminAuth.updateUser(uid, { displayName: name });
    return res.json({ ok: true, message: "Profile updated" });
  } catch (error) {
    console.error("Update user profile error:", error);
    return res.status(500).json({ ok: false, message: "Failed to update profile" });
  }
}

// Update profile photo
export async function updateProfilePhoto(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { photoUrl } = req.body;
    if (!photoUrl) return res.status(400).json({ ok: false, message: "photoUrl required" });
    await adminDb.collection("users").doc(uid).update({
      "profile.photoUrl": photoUrl,
      updatedAt: Date.now(),
    });
    return res.json({ ok: true, message: "Photo updated" });
  } catch (error) {
    console.error("Update photo error:", error);
    return res.status(500).json({ ok: false, message: "Failed to update photo" });
  }
}
import { Request, Response } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";

export async function getBanners(req: Request, res: Response) {
  try {
    const snapshot = await adminDb
      .collection("banners")
      .where("active", "==", true)
      .orderBy("order", "asc")
      .get();
    const banners = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    return res.json({ ok: true, data: banners });
  } catch (error) {
    console.error("Get banners error:", error);
    return res.status(500).json({ ok: false, message: "Failed to get banners" });
  }
}
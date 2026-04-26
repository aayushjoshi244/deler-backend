import { Request, Response } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";

export async function approveProduct(req: Request, res: Response) {
  const { productId } = req.params;
  // ✅ validate and ensure it's a string
  if (!productId || typeof productId !== 'string') {
    return res.status(400).json({ ok: false, message: "Invalid productId" });
  }
  try {
    await adminDb.collection("vendorProductsFlat").doc(productId).update({
      approved: true,
      approvedAt: Date.now(),
    });
    return res.json({ ok: true, message: "Product approved" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ ok: false, message: "Failed to approve product" });
  }
}

export async function rejectProduct(req: Request, res: Response) {
  const { productId } = req.params;
  // ✅ validate
  if (!productId || typeof productId !== 'string') {
    return res.status(400).json({ ok: false, message: "Invalid productId" });
  }
  try {
    await adminDb.collection("vendorProductsFlat").doc(productId).delete();
    return res.json({ ok: true, message: "Product rejected and removed" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ ok: false, message: "Failed to reject product" });
  }
}
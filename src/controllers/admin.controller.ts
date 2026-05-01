import { Request, Response } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { sendVendorNotification } from "../services/notificationService.js";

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

// POST /orders/:orderId/release-payment
export async function releasePayment(req: Request, res: Response) {
  try {
    let { orderId } = req.params;
    if (Array.isArray(orderId)) orderId = orderId[0];
    if (!orderId) return res.status(400).json({ ok: false, message: "Order ID required" });

    // Update global order
    const globalOrderRef = adminDb.collection("orders").doc(orderId);
    const globalOrderSnap = await globalOrderRef.get();
    if (!globalOrderSnap.exists) {
      return res.status(404).json({ ok: false, message: "Order not found" });
    }
    const orderData = globalOrderSnap.data();
    if (orderData?.status !== "COMPLETED" && orderData?.status !== "DELIVERED") {
      return res.status(400).json({ ok: false, message: "Only completed orders can be marked paid" });
    }
    if (orderData?.paymentReleased === true) {
      return res.status(400).json({ ok: false, message: "Payment already released" });
    }

    const updates = {
      paymentReleased: true,
      paymentReleasedAt: Date.now(),
      updatedAt: Date.now(),
    };
    await globalOrderRef.update(updates);

    // Also update user's subcollection order
    const buyerUid = orderData.buyerUid;
    if (buyerUid) {
      const userOrderRef = adminDb
        .collection("users")
        .doc(buyerUid)
        .collection("orders")
        .doc(orderId);
      await userOrderRef.update(updates);
    }

    // Send push notification to vendor (non‑blocking)
    try {
      await sendVendorNotification(
        orderData.vendorUid,
        "💰 Payment Released",
        `Payment for order ${orderId} has been released to your account.`,
        { orderId, type: "payment_released" }
      );
    } catch (notifErr) {
      console.error("Failed to send payment release notification:", notifErr);
    }

    return res.json({ ok: true, message: "Payment released successfully" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: "Failed to release payment" });
  }
}

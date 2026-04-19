import type { Request, Response } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { sendOrderStatusNotification } from "../services/notificationService.js";

// ✅ GET ASSIGNED ORDERS
export async function getDeliveryOrders(req: Request, res: Response) {
  try {
    const deliveryBoyId = req.query.deliveryBoyId as string;

    if (!deliveryBoyId) {
      return res.status(400).json({
        ok: false,
        message: "deliveryBoyId required",
      });
    }

    const snapshot = await adminDb
      .collectionGroup("orders")
      .where("deliveryBoyId", "==", deliveryBoyId)
      .where("status", "==", "ASSIGNED")
      .get();

    const orders = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    return res.json({
      ok: true,
      data: orders,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      ok: false,
      message: "Failed to fetch delivery orders",
    });
  }
}

// ✅ MARK DELIVERED
export async function markDelivered(req: Request, res: Response) {
  try {
    const { orderId } = req.params;
    if (!orderId || typeof orderId !== "string") {
      return res.status(400).json({ ok: false, message: "Invalid orderId" });
    }
    const snapshot = await adminDb
      .collectionGroup("orders")
      .where("orderId", "==", orderId)
      .get();

    if (snapshot.empty) {
      return res.status(404).json({
        ok: false,
        message: "Order not found",
      });
    }

    const orderDoc = snapshot.docs[0];

    if (!orderDoc) {
      return res.status(404).json({
        ok: false,
        message: "Order not found",
      });
    }

    await orderDoc.ref.update({
      status: "COMPLETED",
      deliveredAt: Date.now(),
      updatedAt: Date.now(),
    });
    const orderData = orderDoc.data();
    await sendOrderStatusNotification(orderData.buyerUid, orderId, "COMPLETED");

    return res.json({
      ok: true,
      message: "Order delivered successfully",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      ok: false,
      message: "Failed to mark delivered",
    });
  }
}
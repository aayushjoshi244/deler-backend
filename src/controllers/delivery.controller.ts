import type { Request, Response } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { sendOrderStatusNotification } from "../services/notificationService.js";

// Get available orders (status PROCESSING and not assigned)
export async function getAvailableOrders(req: Request, res: Response) {
  try {
    const snapshot = await adminDb
      .collectionGroup("orders")
      .where("status", "==", "PROCESSING")
      .where("deliveryBoyId", "==", null)
      .get();

    const orders = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    return res.json({ ok: true, data: orders });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to fetch available orders" });
  }
}

// ✅ GET ASSIGNED, OTP_READY, and OUT_FOR_DELIVERY orders for a delivery boy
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
      .where("status", "in", ["ASSIGNED", "OTP_READY", "OUT_FOR_DELIVERY"])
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
      status: "DELIVERED", // was "COMPLETED"
      deliveredAt: Date.now(),
      updatedAt: Date.now(),
    });
    const orderData = orderDoc.data();
    await sendOrderStatusNotification(orderData.buyerUid, orderId, "DELIVERED");

    // inside markDelivered, after retrieving orderData:
    if (orderData.status !== "OUT_FOR_DELIVERY") {
      return res
        .status(400)
        .json({ ok: false, message: "Order not out for delivery" });
    }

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

// Claim an order (assign to this delivery boy)
export async function claimOrder(req: Request, res: Response) {
  const { orderId } = req.params;
  const deliveryBoyId = (req.user as any).uid;

  if (!orderId) {
    return res.status(400).json({ ok: false, message: "orderId required" });
  }

  try {
    const snapshot = await adminDb
      .collectionGroup("orders")
      .where("orderId", "==", orderId)
      .get();

    if (snapshot.empty) {
      return res.status(404).json({ ok: false, message: "Order not found" });
    }

    const orderDoc = snapshot.docs[0];
    // Add a safety check
    if (!orderDoc) {
      return res
        .status(404)
        .json({ ok: false, message: "Order document not found" });
    }

    const orderData = orderDoc.data();

    if (orderData.status !== "PROCESSING" || orderData.deliveryBoyId) {
      return res
        .status(400)
        .json({ ok: false, message: "Order cannot be claimed" });
    }

    await orderDoc.ref.update({
      deliveryBoyId: deliveryBoyId,
      status: "ASSIGNED",
      updatedAt: Date.now(),
    });

    return res.json({ ok: true, message: "Order claimed" });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to claim order" });
  }
}

export async function getAssignedOrders(req: Request, res: Response) {
  const deliveryBoyId = req.query.deliveryBoyId as string;
  if (!deliveryBoyId) {
    return res
      .status(400)
      .json({ ok: false, message: "deliveryBoyId required" });
  }
  try {
    const snapshot = await adminDb
      .collectionGroup("orders")
      .where("deliveryBoyId", "==", deliveryBoyId)
      .get();
    const orders = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    return res.json({ ok: true, data: orders });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to fetch assigned orders" });
  }
}

import type { Request, Response } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { sendOrderStatusNotification, sendVendorNotification } from "../services/notificationService.js";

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
    let { orderId } = req.params;
    if (Array.isArray(orderId)) orderId = orderId[0];
    const deliveryBoyId = (req.user as any)?.uid;

    if (!orderId || typeof orderId !== "string") {
      return res.status(400).json({ ok: false, message: "Invalid orderId" });
    }
    if (!deliveryBoyId) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }

    const snapshot = await adminDb
      .collectionGroup("orders")
      .where("orderId", "==", orderId)
      .get();

    if (snapshot.empty) {
      return res.status(404).json({ ok: false, message: "Order not found" });
    }

    const orderDoc = snapshot.docs[0];
    if (!orderDoc) {
      return res.status(404).json({ ok: false, message: "Order document missing" });
    }

    const orderData = orderDoc.data();

    // ✅ Check status BEFORE updating
    if (orderData.status !== "OUT_FOR_DELIVERY") {
      return res.status(400).json({ ok: false, message: "Order not out for delivery" });
    }
    if (orderData.deliveryBoyId !== deliveryBoyId) {
      return res.status(403).json({ ok: false, message: "Not assigned to you" });
    }

    const updates = {
      status: "DELIVERED",
      deliveryCompleted: true,
      updatedAt: Date.now(),
      deliveredAt: Date.now(),
    };

    // Update global order
    await orderDoc.ref.update(updates);

    // Update user's subcollection
    const buyerUid = orderData.buyerUid;
    if (buyerUid && typeof buyerUid === "string") {
      const userOrderRef = adminDb.collection("users").doc(buyerUid).collection("orders").doc(orderId);
      await userOrderRef.update(updates);
    }

    await sendOrderStatusNotification(buyerUid, orderId, "DELIVERED");

    return res.json({ ok: true, message: "Order delivered successfully" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: "Failed to mark delivered" });
  }
}

// Claim an order (assign to this delivery boy)
export async function claimOrder(req: Request, res: Response) {
  let { orderId } = req.params;
  if (Array.isArray(orderId)) orderId = orderId[0];
  const deliveryBoyId = (req.user as any)?.uid;

  if (!orderId || typeof orderId !== "string") {
    return res.status(400).json({ ok: false, message: "Invalid orderId" });
  }
  if (!deliveryBoyId) {
    return res.status(401).json({ ok: false, message: "Unauthorized" });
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
    if (!orderDoc) {
      return res.status(404).json({ ok: false, message: "Order document missing" });
    }
    const orderData = orderDoc.data();
    const buyerUid = orderData.buyerUid;

    if (!buyerUid || typeof buyerUid !== "string") {
      return res.status(400).json({ ok: false, message: "buyerUid missing" });
    }

    if (orderData.status !== "PROCESSING" || orderData.deliveryBoyId) {
      return res.status(400).json({ ok: false, message: "Order cannot be claimed" });
    }

    const updates = {
      deliveryBoyId: deliveryBoyId,
      status: "ASSIGNED",
      updatedAt: Date.now(),
    };

    // Update global order
    await orderDoc.ref.update(updates);

    // Update user's subcollection order
    const userOrderRef = adminDb.collection("users").doc(buyerUid).collection("orders").doc(orderId);
    await userOrderRef.update(updates);

    // ✅ Send notification to vendor
    await sendVendorNotification(
      orderData.vendorUid,
      "🚚 Delivery Boy Assigned",
      `A delivery boy has been assigned to order ${orderId}.`,
      { orderId, status: "ASSIGNED" }
    );

    return res.json({ ok: true, message: "Order claimed" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: "Failed to claim order" });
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

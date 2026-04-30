import type { Request, Response } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import {
  sendOrderStatusNotification,
  sendVendorNotification,
} from "../services/notificationService.js";

// Get available orders (status PROCESSING and not assigned)
export async function getAvailableOrders(req: Request, res: Response) {
  try {
    const snapshot = await adminDb
      .collection("orders") // ✅ global only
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

// Get delivery orders for a delivery boy
export async function getDeliveryOrders(req: Request, res: Response) {
  try {
    const deliveryBoyId = req.query.deliveryBoyId as string;
    if (!deliveryBoyId) {
      return res
        .status(400)
        .json({ ok: false, message: "deliveryBoyId required" });
    }

    const snapshot = await adminDb
      .collection("orders") // ✅ global only
      .where("deliveryBoyId", "==", deliveryBoyId)
      .where("status", "in", ["ASSIGNED", "OTP_READY", "OUT_FOR_DELIVERY"])
      .get();

    const orders = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    return res.json({ ok: true, data: orders });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to fetch delivery orders" });
  }
}

// Mark delivered – query by document ID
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

    const orderDoc = await adminDb.collection("orders").doc(orderId).get();
    if (!orderDoc.exists) {
      return res.status(404).json({ ok: false, message: "Order not found" });
    }
    const orderData = orderDoc.data();
    if (!orderData) {
      return res.status(404).json({ ok: false, message: "Order data missing" });
    }

    if (orderData.status !== "OUT_FOR_DELIVERY") {
      return res
        .status(400)
        .json({ ok: false, message: "Order not out for delivery" });
    }
    if (orderData.deliveryBoyId !== deliveryBoyId) {
      return res
        .status(403)
        .json({ ok: false, message: "Not assigned to you" });
    }

    const updates = {
      status: "DELIVERED",
      deliveryCompleted: true,
      updatedAt: Date.now(),
      deliveredAt: Date.now(),
    };

    await orderDoc.ref.update(updates);

    const buyerUid = orderData.buyerUid;
    if (buyerUid && typeof buyerUid === "string") {
      const userOrderRef = adminDb
        .collection("users")
        .doc(buyerUid)
        .collection("orders")
        .doc(orderId);
      await userOrderRef.update(updates);
    }

    await sendOrderStatusNotification(buyerUid, orderId, "DELIVERED");

    return res.json({ ok: true, message: "Order delivered successfully" });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to mark delivered" });
  }
}

// Claim order – query by document ID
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
    const orderDoc = await adminDb.collection("orders").doc(orderId).get();
    if (!orderDoc.exists) {
      return res.status(404).json({ ok: false, message: "Order not found" });
    }
    const orderData = orderDoc.data();
    if (!orderData) {
      return res.status(404).json({ ok: false, message: "Order data missing" });
    }
    const buyerUid = orderData.buyerUid;

    if (!buyerUid || typeof buyerUid !== "string") {
      return res.status(400).json({ ok: false, message: "buyerUid missing" });
    }

    if (orderData.status !== "PROCESSING" || orderData.deliveryBoyId) {
      return res
        .status(400)
        .json({ ok: false, message: "Order cannot be claimed" });
    }

    const updates = {
      deliveryBoyId: deliveryBoyId,
      status: "ASSIGNED",
      updatedAt: Date.now(),
    };

    await orderDoc.ref.update(updates);

    const userOrderRef = adminDb
      .collection("users")
      .doc(buyerUid)
      .collection("orders")
      .doc(orderId);
    await userOrderRef.update(updates);

    await sendVendorNotification(
      orderData.vendorUid,
      "🚚 Delivery Boy Assigned",
      `A delivery boy has been assigned to order ${orderId}.`,
      { orderId, status: "ASSIGNED" },
    );

    // Add this inside claimOrder after updating the order
    await sendOrderStatusNotification(
      buyerUid,
      orderId,
      "ASSIGNED",
      "📦 Your Order is out for delivery. 🚚 A Delivery boy is assigned to your order.",
    );

    return res.json({ ok: true, message: "Order claimed" });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to claim order" });
  }
}

// Get all assigned orders for a delivery boy (simple list)
export async function getAssignedOrders(req: Request, res: Response) {
  const deliveryBoyId = req.query.deliveryBoyId as string;
  if (!deliveryBoyId) {
    return res
      .status(400)
      .json({ ok: false, message: "deliveryBoyId required" });
  }
  try {
    const snapshot = await adminDb
      .collection("orders")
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

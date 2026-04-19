import type { Request, Response } from "express";
import { z } from "zod";
import { adminDb } from "../lib/firebaseAdmin.js";
import type { OrderDoc } from "../types/order.js";
import { sendOrderStatusNotification } from "../services/notificationService.js";

function normalizeTimestamp(value: unknown): number {
  if (
    value &&
    typeof value === "object" &&
    "toMillis" in value &&
    typeof (value as { toMillis: () => number }).toMillis === "function"
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }

  if (typeof value === "number") {
    return value;
  }

  return 0;
}

function mapOrderDoc(userId: string, orderId: string, data: OrderDoc) {
  return {
    id: orderId,
    userId,
    ...data,
  };
}

export async function listAdminOrders(req: Request, res: Response) {
  try {
    const status =
      typeof req.query.status === "string" ? req.query.status.trim() : "";
    const takeRaw =
      typeof req.query.take === "string" ? Number(req.query.take) : 50;

    const take =
      Number.isFinite(takeRaw) && takeRaw > 0 ? Math.min(takeRaw, 200) : 50;

    const usersSnap = await adminDb.collection("users").get();

    const ordersNested = await Promise.all(
      usersSnap.docs.map(async (userDoc) => {
        const userId = userDoc.id;
        const ordersSnap = await adminDb
          .collection("users")
          .doc(userId)
          .collection("orders")
          .get();

        return ordersSnap.docs.map((orderDoc) =>
          mapOrderDoc(userId, orderDoc.id, orderDoc.data() as OrderDoc),
        );
      }),
    );

    let orders = ordersNested.flat();

    if (status) {
      const normalizedStatus = status.toUpperCase();
      orders = orders.filter(
        (order) =>
          String(order.status ?? "").toUpperCase() === normalizedStatus,
      );
    }

    orders.sort((a, b) => {
      const aTime = normalizeTimestamp(a.createdAt);
      const bTime = normalizeTimestamp(b.createdAt);
      return bTime - aTime;
    });

    return res.json({
      ok: true,
      data: orders.slice(0, take),
    });
  } catch (error) {
    console.error("Failed to list admin orders:", error);
    return res.status(500).json({
      ok: false,
      message: "Failed to list orders",
    });
  }
}

export async function getAdminOrder(req: Request, res: Response) {
  try {
    const paramsSchema = z.object({
      userId: z.string().min(1),
      orderId: z.string().min(1),
    });

    const parsed = paramsSchema.safeParse(req.params);

    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid route params",
      });
    }

    const { userId, orderId } = parsed.data;

    const snap = await adminDb
      .collection("users")
      .doc(userId)
      .collection("orders")
      .doc(orderId)
      .get();

    if (!snap.exists) {
      return res.status(404).json({
        ok: false,
        message: "Order not found",
      });
    }

    return res.json({
      ok: true,
      data: mapOrderDoc(userId, snap.id, snap.data() as OrderDoc),
    });
  } catch (error) {
    console.error("Failed to get admin order:", error);
    return res.status(500).json({
      ok: false,
      message: "Failed to get order",
    });
  }
}

export async function updateAdminOrderStatus(req: Request, res: Response) {
  try {
    const paramsSchema = z.object({
      userId: z.string().min(1),
      orderId: z.string().min(1),
    });

    const bodySchema = z.object({
      status: z.enum(["PLACED", "PROCESSING", "COMPLETED", "CANCELLED"]),
    });

    const paramsParsed = paramsSchema.safeParse(req.params);
    const bodyParsed = bodySchema.safeParse(req.body);

    if (!paramsParsed.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid route params",
      });
    }

    if (!bodyParsed.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid request body",
        errors: bodyParsed.error.flatten(),
      });
    }

    const { userId, orderId } = paramsParsed.data;
    const { status } = bodyParsed.data;

    const orderRef = adminDb
      .collection("users")
      .doc(userId)
      .collection("orders")
      .doc(orderId);

    const snap = await orderRef.get();

    if (!snap.exists) {
      return res.status(404).json({
        ok: false,
        message: "Order not found",
      });
    }

    await orderRef.update({
      status,
      updatedAt: new Date(),
    });

    const updatedSnap = await orderRef.get();

    return res.json({
      ok: true,
      message: "Order status updated",
      data: mapOrderDoc(userId, updatedSnap.id, updatedSnap.data() as OrderDoc),
    });
  } catch (error) {
    console.error("Failed to update admin order status:", error);
    return res.status(500).json({
      ok: false,
      message: "Failed to update order status",
    });
  }
}

export async function assignDeliveryBoy(req: Request, res: Response) {
  try {
    console.log("📦 assignDeliveryBoy called", { params: req.params, body: req.body });
    const paramsSchema = z.object({
      orderId: z.string().min(1),
    });

    const bodySchema = z.object({
      deliveryBoyId: z.string().min(1),
    });

    const paramsParsed = paramsSchema.safeParse(req.params);
    const bodyParsed = bodySchema.safeParse(req.body);

    if (!paramsParsed.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid route params",
      });
    }

    if (!bodyParsed.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid request body",
        errors: bodyParsed.error.flatten(),
      });
    }

    const { orderId } = paramsParsed.data;
    const { deliveryBoyId } = bodyParsed.data;

    // 🔹 Find order using collectionGroup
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
    const orderRef = orderDoc.ref;
    const orderData = orderDoc.data() as OrderDoc;
    console.log("Order data:", { id: orderId, status: orderData.status, buyerUid: orderData.buyerUid });

    // 🔹 Validate status
    if (!["PROCESSING", "ASSIGNED"].includes(orderData.status as string)) {
      return res.status(400).json({
        ok: false,
        message: `Cannot assign delivery in status ${orderData.status}`,
      });
    }

    // 🔹 Update order
    await orderRef.update({
      deliveryBoyId,
      assignedAt: Date.now(),
      status: "ASSIGNED",
      updatedAt: Date.now(),
    });

    console.log("Order updated, sending notification...");
    // ✅ Send push notification to buyer (safely)
    if (orderData.buyerUid) {
      await sendOrderStatusNotification(
        orderData.buyerUid,
        orderId,
        "ASSIGNED",
      );
    } else {
      console.warn(
        `Order ${orderId} has no buyerUid, cannot send notification`,
      );
    }

    return res.json({
      ok: true,
      message: "Delivery boy assigned successfully",
      data: {
        orderId,
        deliveryBoyId,
      },
    });
  } catch (error) {
    console.error("Failed to assign delivery boy:", error);
    return res.status(500).json({
      ok: false,
      message: "Failed to assign delivery boy",
    });
  }
}

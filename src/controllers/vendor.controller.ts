import type { Request, Response } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { sendOrderStatusNotification } from "../services/notificationService.js";

export async function getVendorOrders(req: Request, res: Response) {
  try {
    const vendorUid = req.query.vendorUid as string;

    if (!vendorUid) {
      return res.status(400).json({
        ok: false,
        message: "vendorUid required",
      });
    }

    const usersSnap = await adminDb.collection("users").get();

    const results: any[] = [];

    for (const user of usersSnap.docs) {
      const ordersSnap = await adminDb
        .collection("users")
        .doc(user.id)
        .collection("orders")
        .where("vendorUid", "==", vendorUid)
        .where("status", "in", ["PLACED", "PROCESSING"]) // ✅ FIXED
        .get();

      ordersSnap.forEach((doc) => {
        results.push({
          id: doc.id,
          ...doc.data(),
        });
      });
    }

    return res.json({
      ok: true,
      data: results,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      ok: false,
      message: "Failed to fetch vendor orders",
    });
  }
}

export async function acceptVendorOrder(req: Request, res: Response) {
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

    const orderRef = orderDoc.ref;

    await orderRef.update({
      status: "PROCESSING",
      updatedAt: Date.now(),
    });

    await sendOrderStatusNotification(
      orderDoc.data().buyerUid,
      orderId,
      "PROCESSING",
    );

    return res.json({
      ok: true,
      message: "Order accepted by vendor",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      ok: false,
      message: "Failed to accept order",
    });
  }
}

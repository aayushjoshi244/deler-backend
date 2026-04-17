import { Request, Response } from "express";
import { z } from "zod";
import { adminDb } from "../lib/firebaseAdmin.js";

const createOrderSchema = z.object({
  buyerName: z.string(),
  buyerPhone: z.string(),
  buyerUid: z.string(),

  vendorUid: z.string(),

  address: z.object({
    line1: z.string(),
    city: z.string(),
    state: z.string(),
    pincode: z.string(),
  }),

  items: z.array(
    z.object({
      productId: z.string(),
      name: z.string(),
      qty: z.number(),
      unitPrice: z.number(),
    })
  ),

  total: z.number(),
  subtotal: z.number(),
  tax: z.number(),

  paymentMethod: z.string(),
});

export async function createOrder(req: Request, res: Response) {
  try {
    const parsed = createOrderSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid body",
        errors: parsed.error.flatten(),
      });
    }

    const data = parsed.data;

    // 🔥 Fetch vendor info
    const vendorSnap = await adminDb
      .collection("vendors")
      .doc(data.vendorUid)
      .get();

    const vendorData = vendorSnap.data();

    const orderRef = adminDb
      .collection("users")
      .doc(data.buyerUid)
      .collection("orders")
      .doc();

    await orderRef.set({
      orderId: orderRef.id, // ✅ CRITICAL

      buyerName: data.buyerName,
      buyerPhone: data.buyerPhone,
      buyerUid: data.buyerUid,

      vendorUid: data.vendorUid,

      // ✅ ADD THIS
      vendorName: vendorData?.name || "",
      vendorAddress: vendorData?.address || {},

      address: data.address,
      items: data.items,

      total: data.total,
      subtotal: data.subtotal,
      tax: data.tax,

      status: "PLACED",
      paymentMethod: data.paymentMethod,

      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    return res.json({
      ok: true,
      message: "Order created",
      orderId: orderRef.id,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      ok: false,
      message: "Failed to create order",
    });
  }
}

export async function getUserOrders(req: Request, res: Response) {
  try {
    const { buyerUid } = req.query;

    if (!buyerUid) {
      return res.status(400).json({
        ok: false,
        message: "buyerUid required",
      });
    }

    const snapshot = await adminDb
      .collection("users")
      .doc(buyerUid as string)
      .collection("orders")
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
      message: "Failed to fetch orders",
    });
  }
}
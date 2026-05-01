import { Request, Response } from "express";
import { z } from "zod";
import { adminDb } from "../lib/firebaseAdmin.js";
import { sendVendorNotification } from "../services/notificationService.js";

const createOrderSchema = z.object({
  buyerName: z.string(),
  buyerPhone: z.string(),
  buyerUid: z.string(),
  vendorUid: z.string(),
  address: z.string(), // ✅ now a string
  buildingName: z.string().optional(), // ✅ new
  landmark: z.string().optional(), // ✅ new
  notes: z.string().optional(), // ✅ new
  items: z.array(
    z.object({
      productId: z.string(),
      name: z.string(),
      qty: z.number(),
      unitPrice: z.number(),
      image: z.string().optional(),
    }),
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

    // Fetch vendor info
    const vendorSnap = await adminDb
      .collection("vendors")
      .doc(data.vendorUid)
      .get();

    if (!vendorSnap.exists) {
      return res.status(400).json({ ok: false, message: "Vendor not found" });
    }
    const vendorData = vendorSnap.data();

    // ✅ Get vendor's store address (pickup location)
    const vendorAddressString =
      vendorData?.store?.address ||
      vendorData?.profile?.address ||
      "";

    const orderRef = adminDb
      .collection("users")
      .doc(data.buyerUid)
      .collection("orders")
      .doc();

    const now = Date.now();

    const orderData = {
      orderId: orderRef.id,
      buyerName: data.buyerName,
      buyerPhone: data.buyerPhone,
      buyerUid: data.buyerUid,
      vendorUid: data.vendorUid,
      vendorName: vendorData?.name || "",
      vendorPhone: vendorData?.phone || vendorData?.vendor_phone || "",
      vendorAddress: vendorAddressString,   // ✅ now a string (pickup address)
      address: data.address,                // delivery address
      buildingName: data.buildingName || "",
      landmark: data.landmark || "",
      deliveryNotes: data.notes || "",
      items: data.items,
      total: data.total,
      subtotal: data.subtotal,
      tax: data.tax,
      status: "PLACED",
      paymentMethod: data.paymentMethod,
      createdAt: now,
      updatedAt: now,
      paymentReleased: false,
      paymentReleasedAt: null,
    };

    // 1. Write to user's subcollection
    await orderRef.set(orderData);

    // 2. Write to global orders collection
    const globalOrderRef = adminDb.collection("orders").doc(orderRef.id);
    await globalOrderRef.set({
      ...orderData,
      deliveryBoyId: null,
      otp: null,
      otpExpiry: null,
      vendorCompleted: false,
      deliveryCompleted: false,
    });

    // ✅ Send push notification to vendor
    await sendVendorNotification(
      data.vendorUid,
      `📦 New Order Received, ${vendorData?.name || "Vendor"}!`,
      `An order worth ₹${data.total} has been placed. Grab it fast! 🚀`,
      { orderId: orderRef.id, status: "PLACED" }
    );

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
    // 1. Validate query param
    const buyerUidRaw = req.query.buyerUid;

    if (typeof buyerUidRaw !== "string" || buyerUidRaw.trim().length === 0) {
      return res.status(400).json({
        ok: false,
        message:
          "buyerUid query param is required and must be a non-empty string",
      });
    }

    const buyerUid = buyerUidRaw.trim();

    // 2. Optional limit (default 50, max 200)
    const limitRaw = req.query.limit;
    let limit = 50;

    if (typeof limitRaw === "string") {
      const parsed = parseInt(limitRaw, 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        limit = Math.min(parsed, 200);
      }
    }

    // 3. Fetch orders sorted by newest first
    const snapshot = await adminDb
      .collection("users")
      .doc(buyerUid)
      .collection("orders")
      .orderBy("createdAt", "desc")
      .limit(limit)
      .get();

    // 4. Map Firestore docs → clean JSON
    //    We spread doc.data() FIRST, then set `id = doc.id` last
    //    so `id` always wins even if the doc has a conflicting field.
    const orders = snapshot.docs.map((doc) => ({
      ...doc.data(),
      id: doc.id,
    }));

    return res.json({
      ok: true,
      data: orders,
    });
  } catch (err) {
    console.error("getUserOrders failed:", err);
    return res.status(500).json({
      ok: false,
      message: "Failed to fetch orders",
    });
  }
}
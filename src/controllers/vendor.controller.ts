import type { Request, Response } from "express";
import { adminDb, adminAuth } from "../lib/firebaseAdmin.js";
import { sendOrderStatusNotification } from "../services/notificationService.js";
import { updateAddress } from "./address.controller.js";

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

// PUT /vendor/profile
export async function updateVendorProfile(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { name, phone, email, address, photoUrl } = req.body;
    const updates: any = {};
    if (name !== undefined) updates.name = name;
    if (phone !== undefined) updates.phone = phone;
    if (email !== undefined) updates.email = email;
    if (address !== undefined) updates["profile.address"] = address;
    if (photoUrl !== undefined) updates["profile.profileImageUrl"] = photoUrl;
    updates.updatedAt = Date.now();
    await adminDb.collection("vendors").doc(uid).update(updates);
    return res.json({ ok: true });
  } catch (error) {
    console.error("Update vendor profile error:", error);
    return res.status(500).json({ ok: false, message: "Failed to update profile" });
  }
}

// GET /vendor/profile
export async function getVendorProfile(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const doc = await adminDb.collection("vendors").doc(uid).get();
    if (!doc.exists) {
      return res.status(404).json({ ok: false, message: "Vendor not found" });
    }
    const data = doc.data();
    return res.json({ ok: true, data });
  } catch (error) {
    console.error("Get vendor profile error:", error);
    return res.status(500).json({ ok: false, message: "Failed to get profile" });
  }
}

// it /vendor/bank
export async function updateVendorBank(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { holder, bankName, accountNumber, ifsc } = req.body;
    await adminDb.collection("vendors").doc(uid).update({
      "bank.holder": holder,
      "bank.bankName": bankName,
      "bank.accountNumber": accountNumber,
      "bank.ifsc": ifsc,
      "bankCompleted": true,
      updatedAt: Date.now(),
    });
    return res.json({ ok: true});
  } catch (error) {
    console.error("Update vendor bank error:", error);
    return res.status(500).json({ ok: false, message: "Failed to update bank"});
  }
}

// PUT /vendor/gst
export async function updateVendorGst(req: Request, res: Response) {
  try{
    const uid = (req.user as any).uid;
    const { gstin, legalName } = req.body;
    await adminDb.collection("vendors").doc(uid).update({
      "gst.gstin": gstin,
      "gst.legalName": legalName,
      "gstCompleted": true,
      updatedAt: Date.now(),
    });
    return res.json({ ok: true });
  } catch (error) {
    console.error("Update vendor gst error:", error);
    return res.status(500).json({ ok: false, message: "Failed to update gst" });
  }
}

//PUT /vendor/store
export async function updateVendorStore(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { storeName, category, address } = req.body;
    await adminDb.collection("vendors").doc(uid).update({
      "store.storeName": storeName,
      "store.category": category,
      "store.address": address,
      "storeCompleted": true,
      updatedAt: Date.now()
    });
    return res.json({ ok: true});
  } catch (error) {
    console.error("Update vendor store error:", error);
    return res.status(500).json({ ok: false, message: "Failed to update store"})
  }
}
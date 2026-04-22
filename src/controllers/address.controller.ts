import { Request, Response } from "express";
import { z } from "zod";
import { adminDb } from "../lib/firebaseAdmin.js";

const addressSchema = z.object({
  label: z.string().optional(),
  line1: z.string(),
  line2: z.string().optional(),
  city: z.string(),
  state: z.string(),
  pincode: z.string(),
  phone: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

// GET /addresses
export async function getAddresses(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const snapshot = await adminDb
      .collection("users")
      .doc(uid)
      .collection("addresses")
      .get();
    const addresses = snapshot.docs.map((doc) => ({
      ...doc.data(),
      addressId: doc.id, // ✅ document ID takes precedence
    }));
    return res.json({ ok: true, data: addresses });
  } catch (error) {
    console.error("Get addresses error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to get addresses" });
  }
}

// POST /addresses
export async function addAddress(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ ok: false, message: "Invalid address data" });
    }
    const addressData = parsed.data;
    const addrRef = adminDb
      .collection("users")
      .doc(uid)
      .collection("addresses")
      .doc();
    await addrRef.set({
      ...addressData,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    return res.json({
      ok: true,
      message: "Address added",
      addressId: addrRef.id,
    });
  } catch (error) {
    console.error("Add address error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to add address" });
  }
}

// PUT /addresses/:addressId
// PUT /addresses/:addressId
export async function updateAddress(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { addressId } = req.params;
    // ✅ Validate addressId is a string
    if (!addressId || typeof addressId !== "string") {
      return res.status(400).json({ ok: false, message: "Invalid addressId" });
    }

    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ ok: false, message: "Invalid address data" });
    }
    const addressData = parsed.data;

    await adminDb
      .collection("users")
      .doc(uid)
      .collection("addresses")
      .doc(addressId)
      .update({
        ...addressData,
        updatedAt: Date.now(),
      });

    return res.json({ ok: true, message: "Address updated" });
  } catch (error) {
    console.error("Update address error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to update address" });
  }
}

// DELETE /addresses/:addressId
export async function deleteAddress(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { addressId } = req.params;
    // ✅ Validate addressId is a string
    if (!addressId || typeof addressId !== "string") {
      return res.status(400).json({ ok: false, message: "Invalid addressId" });
    }

    await adminDb
      .collection("users")
      .doc(uid)
      .collection("addresses")
      .doc(addressId)
      .delete();

    return res.json({ ok: true, message: "Address deleted" });
  } catch (error) {
    console.error("Delete address error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to delete address" });
  }
}

// PATCH /addresses/selected
// PATCH /addresses/selected
export async function setSelectedAddress(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { addressId } = req.body;
    // ✅ Validate addressId is a non‑empty string
    if (!addressId || typeof addressId !== "string") {
      return res
        .status(400)
        .json({
          ok: false,
          message: "addressId required and must be a string",
        });
    }

    await adminDb.collection("users").doc(uid).update({
      "profile.selectedAddressId": addressId,
      updatedAt: Date.now(),
    });

    return res.json({ ok: true, message: "Selected address updated" });
  } catch (error) {
    console.error("Set selected address error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to set selected address" });
  }
}

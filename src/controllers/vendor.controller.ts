import type { Request, Response } from "express";
import { adminDb, adminAuth } from "../lib/firebaseAdmin.js";
import { sendOrderStatusNotification } from "../services/notificationService.js";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import fs from "fs";
import { updateAddress } from "./address.controller.js";

const upload = multer({ dest: "/tmp/uploads/" });

function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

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
    return res
      .status(500)
      .json({ ok: false, message: "Failed to update profile" });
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
    return res
      .status(500)
      .json({ ok: false, message: "Failed to get profile" });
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
      bankCompleted: true,
      updatedAt: Date.now(),
    });
    return res.json({ ok: true });
  } catch (error) {
    console.error("Update vendor bank error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to update bank" });
  }
}

// PUT /vendor/gst
export async function updateVendorGst(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const { gstin, legalName } = req.body;
    await adminDb.collection("vendors").doc(uid).update({
      "gst.gstin": gstin,
      "gst.legalName": legalName,
      gstCompleted: true,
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
      storeCompleted: true,
      updatedAt: Date.now(),
    });
    return res.json({ ok: true });
  } catch (error) {
    console.error("Update vendor store error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to update store" });
  }
}

// GET /vendor/products
export async function getVendorProducts(req: Request, res: Response) {
  const uid = (req.user as any).uid;
  const snapshot = await adminDb
    .collection("vendorProductsFlat")
    .where("ownerUid", "==", uid)
    .orderBy("createdAt", "desc")
    .get();

  const products = snapshot.docs.map((doc) => {
    const data = doc.data();
    const description = data.description || {};
    // Ensure brandIds and modelIds are arrays
    const brandIds = Array.isArray(description.brandIds)
      ? description.brandIds
      : [];
    const modelIds = Array.isArray(description.modelIds)
      ? description.modelIds
      : [];

    return {
      id: doc.id,
      ...data,
      description: {
        ...description,
        brandIds,
        modelIds,
      },
    };
  });

  return res.json({ ok: true, data: products });
}

// POST /vendor/products
export const uploadProductImages = upload.array("images", 6);
export async function createProduct(req: Request, res: Response) {
  try {
    const uid = (req.user as any).uid;
    const files = req.files as Express.Multer.File[];
    const body = req.body;

    // Helper to strip surrounding quotes
    const strip = (val: any): string => {
      if (typeof val !== 'string') return '';
      return val.replace(/^"|"$/g, '');
    };

    // String fields
    const productName = strip(body.productName);
    const productTypeLabel = strip(body.productTypeLabel);
    const productCategoryId = strip(body.productCategoryId);
    const productCategoryLabel = strip(body.productCategoryLabel);
    const manufacturer = strip(body.manufacturer);
    const countryOfOrigin = strip(body.countryOfOrigin);

    // Numeric fields (strip quotes then parse)
    const toNum = (val: any, def = 0): number => {
      if (val === undefined || val === null) return def;
      const s = strip(val);
      const n = parseFloat(s);
      return isNaN(n) ? def : n;
    };

    const minOrderQty = toNum(body.minOrderQty, 0);
    const mrp = toNum(body.mrp, 0);
    const sellingPrice = toNum(body.sellingPrice, 0);
    const gstPercent = toNum(body.gstPercent, 0);
    const lengthCm = toNum(body.lengthCm, 0);
    const widthCm = toNum(body.widthCm, 0);
    const heightCm = toNum(body.heightCm, 0);
    const weightGrams = toNum(body.weightGrams, 0);
    const finalPrice = sellingPrice * (1 + gstPercent / 100);

    // Arrays (brandIds, modelIds) – they come as JSON strings, possibly with outer quotes
    let brandIdsArray: string[] = [];
    let modelIdsArray: string[] = [];
    try {
      let rawBrands = strip(body.brandIds);
      if (rawBrands) brandIdsArray = JSON.parse(rawBrands);
    } catch (e) { console.warn("Failed to parse brandIds", e); }
    try {
      let rawModels = strip(body.modelIds);
      if (rawModels) modelIdsArray = JSON.parse(rawModels);
    } catch (e) { console.warn("Failed to parse modelIds", e); }

    // Upload images
    const imageUrls: string[] = [];
    for (const file of files) {
      const result = await cloudinary.uploader.upload(file.path, {
        folder: `vendor_products/${uid}`,
      });
      imageUrls.push(result.secure_url);
      fs.unlink(file.path, () => {});
    }

    // Get vendor phone ID
    const vendorDoc = await adminDb.collection("vendors").doc(uid).get();
    if (!vendorDoc.exists) {
      return res.status(400).json({ ok: false, message: "Vendor profile not found" });
    }
    const vendorData = vendorDoc.data();
    const vendorPhoneId = vendorData?.phoneId || vendorData?.vendor_phone || vendorData?.phone;
    if (!vendorPhoneId) {
      return res.status(400).json({ ok: false, message: "Vendor phone number missing" });
    }

    const docRef = adminDb.collection("vendorProductsFlat").doc();
    const now = Date.now();

    const productData = {
      id: docRef.id,
      ownerUid: uid,
      vendorPhoneId,
      status: "active",
      approved: false,
      productName,
      productTypeLabel,
      productCategoryId,
      productCategory: productCategoryId,
      productCategoryLabel,
      createdAt: now,
      updatedAt: now,
      description: {
        images: imageUrls,
        brandIds: brandIdsArray,
        modelIds: modelIdsArray,
        manufacturer,
        countryOfOrigin,
        minOrderQty,
      },
      dimension: {
        lengthCm,
        widthCm,
        heightCm,
        weightGrams,
      },
      pricing: {
        mrp,
        sellingPrice,
        gstPercent,
        finalPrice,
      },
    };

    await docRef.set(productData);
    return res.json({ ok: true, productId: docRef.id });
  } catch (error) {
    console.error("Create product error:", error);
    return res.status(500).json({ ok: false, message: "Failed to create product" });
  }
}

// PUT /vendor/products/:productId
export const uploadProductImagesUpdate = upload.array("images", 6);
export async function updateProduct(req: Request, res: Response) {
  try {
    const { productId } = req.params;
    if (!productId || typeof productId !== "string") {
      return res.status(400).json({ ok: false, message: "Invalid productId" });
    }
    const uid = (req.user as any).uid;
    const files = req.files as Express.Multer.File[];
    const {
      productName,
      brandIds,
      modelIds,
      manufacturer,
      minOrderQty,
      mrp,
      sellingPrice,
      gstPercent,
      lengthCm,
      widthCm,
      heightCm,
      weightGrams,
      countryOfOrigin,
      keepRemoteImages,
    } = req.body;

    // Upload new images
    let newImageUrls: string[] = [];
    for (const file of files) {
      const result = await cloudinary.uploader.upload(file.path, {
        folder: `vendor_products/${uid}`,
      });
      newImageUrls.push(result.secure_url);
      fs.unlink(file.path, () => {});
    }

    const keepRemote = JSON.parse(keepRemoteImages || "[]");
    const finalImages = [...keepRemote, ...newImageUrls];
    const brandIdsArray = JSON.parse(brandIds || "[]");
    const modelIdsArray = JSON.parse(modelIds || "[]");

    const updateData = {
      productName: productName.trim(),
      updatedAt: Date.now(),
      description: {
        images: finalImages,
        brandIds: brandIdsArray,
        modelIds: modelIdsArray,
        manufacturer: manufacturer?.trim() || "",
        countryOfOrigin: countryOfOrigin?.trim() || "",
        minOrderQty: parseInt(minOrderQty),
      },
      dimension: {
        lengthCm: parseFloat(lengthCm) || 0,
        widthCm: parseFloat(widthCm) || 0,
        heightCm: parseFloat(heightCm) || 0,
        weightGrams: parseFloat(weightGrams) || 0,
      },
      pricing: {
        mrp: parseFloat(mrp) || 0,
        sellingPrice: parseFloat(sellingPrice) || 0,
        gstPercent: parseFloat(gstPercent) || 0,
        finalPrice:
          parseFloat(sellingPrice) * (1 + parseFloat(gstPercent) / 100),
      },
    };
    await adminDb
      .collection("vendorProductsFlat")
      .doc(productId)
      .update(updateData);
    return res.json({ ok: true });
  } catch (error) {
    console.error("Update product error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to update product" });
  }
}

// DELETE /vendor/products/:productId
export async function deleteProduct(req: Request, res: Response) {
  try {
    const { productId } = req.params;
    if (!productId || typeof productId !== "string") {
      return res.status(400).json({ ok: false, message: "Invalid productId" });
    }
    await adminDb.collection("vendorProductsFlat").doc(productId).delete();
    return res.json({ ok: true });
  } catch (error) {
    console.error("Delete product error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to delete product" });
  }
}

// Vendor: generate OTP for an assigned order
export async function generateOrderOtp(req: Request, res: Response) {
  const { orderId } = req.params;
  const vendorUid = (req.user as any).uid;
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
      return res.status(404).json({ ok: false, message: "Order document not found" });
    }
    const orderData = orderDoc.data();
    if (orderData.vendorUid !== vendorUid) {
      return res.status(403).json({ ok: false, message: "Not your order" });
    }
    if (orderData.status !== "ASSIGNED") {
      return res.status(400).json({ ok: false, message: "Order not ready for OTP" });
    }
    const otp = generateOtp();
    const expiry = Date.now() + 10 * 60 * 1000; // 10 minutes
    await orderDoc.ref.update({
      otp,
      otpExpiry: expiry,
      status: "OTP_READY",
      updatedAt: Date.now(),
    });
    return res.json({ ok: true, otp });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: "Failed to generate OTP" });
  }
}

// Vendor: verify OTP (hand over order to delivery boy)
export async function verifyOrderOtp(req: Request, res: Response) {
  const { orderId } = req.params;
  const { otp } = req.body;
  const vendorUid = (req.user as any).uid;
  if (!otp || typeof otp !== "string") {
    return res.status(400).json({ ok: false, message: "OTP required" });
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
      return res.status(404).json({ ok: false, message: "Order document not found" });
    }
    const orderData = orderDoc.data();
    if (orderData.vendorUid !== vendorUid) {
      return res.status(403).json({ ok: false, message: "Not your order" });
    }
    if (orderData.status !== "OTP_READY") {
      return res.status(400).json({ ok: false, message: "OTP not ready" });
    }
    if (orderData.otp !== otp) {
      return res.status(400).json({ ok: false, message: "Invalid OTP" });
    }
    if (orderData.otpExpiry < Date.now()) {
      return res.status(400).json({ ok: false, message: "OTP expired" });
    }
    await orderDoc.ref.update({
      otp: null,
      otpExpiry: null,
      status: "OUT_FOR_DELIVERY",
      vendorCompleted: true,
      updatedAt: Date.now(),
    });
    return res.json({ ok: true, message: "OTP verified, order out for delivery" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: "Failed to verify OTP" });
  }
}

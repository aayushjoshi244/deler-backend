import type { Request, Response } from "express";
import { adminDb, adminAuth } from "../lib/firebaseAdmin.js";
import {
  sendDeliveryBoyNotification,
  sendOrderStatusNotification,
  sendToAllDeliveryBoys,
} from "../services/notificationService.js";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import fs from "fs";
import { updateAddress } from "./address.controller.js";
import { deleteImage, extractPublicIdFromUrl } from "../services/cloudinaryService.js";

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

    // ✅ Query the global orders collection (single read, no looping)
    const snapshot = await adminDb
      .collection("orders")
      .where("vendorUid", "==", vendorUid)
      .orderBy("createdAt", "desc")
      .get();

    const results = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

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

    if (snapshot.empty || snapshot.docs.length === 0) {
      return res.status(404).json({ ok: false, message: "Order not found" });
    }

    const orderDoc = snapshot.docs[0];
    if (!orderDoc) {
      return res
        .status(404)
        .json({ ok: false, message: "Order document missing" });
    }

    const orderData = orderDoc.data();
    const buyerUid = orderData.buyerUid;
    if (!buyerUid) {
      return res.status(400).json({ ok: false, message: "buyerUid missing" });
    }

    const vendorUid = orderData.vendorUid;
    if (!vendorUid) {
      return res.status(400).json({ ok: false, message: "vendorUid missing" });
    }

    // Fetch vendor's store name
    const vendorDoc = await adminDb.collection("vendors").doc(vendorUid).get();
    const vendorData = vendorDoc.data();
    const vendorName = vendorData?.store?.storeName || vendorData?.name || "Vendor";

    const updates = {
      status: "PROCESSING",
      updatedAt: Date.now(),
    };

    // Update global collection
    const globalOrderRef = orderDoc.ref;
    // Update user's subcollection
    const userOrderRef = adminDb
      .collection("users")
      .doc(buyerUid)
      .collection("orders")
      .doc(orderId);

    await Promise.all([
      globalOrderRef.update(updates),
      userOrderRef.update(updates),
    ]);

    await sendOrderStatusNotification(buyerUid, orderId, "PROCESSING");

    // Broadcast to all delivery boys
    await sendToAllDeliveryBoys(
      "📦 New Order Available!",
      `A new order from ${vendorName} is ready for pickup. Grab it fast! 🚀`,
      { orderId, vendorUid, status: "PROCESSING" }
    );

    return res.json({ ok: true, message: "Order accepted by vendor" });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to accept order" });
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
    // ✅ Mark the profile step as completed
    updates.profileCompleted = true;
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

    // Flatten the document to match what Android expects
    const profile = {
      // Basic info
      name: data?.name || null,
      phone: data?.phone || data?.vendor_phone || null,
      email: data?.email || null,
      address: data?.profile?.address || data?.address || null,
      photoUrl: data?.profile?.profileImageUrl || null,
      profileCompleted: data?.profileCompleted || false,

      // Bank details (nested under "bank")
      bankHolder: data?.bank?.holder || null,
      bankName: data?.bank?.bankName || null,
      bankAccount: data?.bank?.accountNumber || null,
      bankIfsc: data?.bank?.ifsc || null,
      bankCompleted: data?.bankCompleted || false,

      // GST details (nested under "gst")
      gstin: data?.gst?.gstin || null,
      gstLegalName: data?.gst?.legalName || null,
      gstCompleted: data?.gstCompleted || false,

      // Store details (nested under "store")
      storeName: data?.store?.storeName || null,
      storeCategory: data?.store?.category || null,
      storeAddress: data?.store?.address || null,
      storeCompleted: data?.storeCompleted || false,
    };

    return res.json({ ok: true, data: profile });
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
      if (typeof val !== "string") return "";
      return val.replace(/^"|"$/g, "");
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
    } catch (e) {
      console.warn("Failed to parse brandIds", e);
    }
    try {
      let rawModels = strip(body.modelIds);
      if (rawModels) modelIdsArray = JSON.parse(rawModels);
    } catch (e) {
      console.warn("Failed to parse modelIds", e);
    }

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
      return res
        .status(400)
        .json({ ok: false, message: "Vendor profile not found" });
    }
    const vendorData = vendorDoc.data();
    const vendorPhoneId =
      vendorData?.phoneId || vendorData?.vendor_phone || vendorData?.phone;
    if (!vendorPhoneId) {
      return res
        .status(400)
        .json({ ok: false, message: "Vendor phone number missing" });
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
    return res
      .status(500)
      .json({ ok: false, message: "Failed to create product" });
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

    // Calculate final price once
    const sellingPriceNum = parseFloat(sellingPrice) || 0;
    const gstPercentNum = parseFloat(gstPercent) || 0;
    const finalPrice = sellingPriceNum * (1 + gstPercentNum / 100);

    const updateData = {
      productName: productName.trim(),
      updatedAt: Date.now(),
      finalPrice,                                // ✅ top‑level price (used by Deler app)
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
        sellingPrice: sellingPriceNum,
        gstPercent: gstPercentNum,
        finalPrice,                              // ✅ nested price
      },
    };

    // 1. Update vendorProductsFlat
    await adminDb
      .collection("vendorProductsFlat")
      .doc(productId)
      .update(updateData);

    // 2. Also update publicProducts if it exists (already approved)
    const publicProductRef = adminDb.collection("publicProducts").doc(productId);
    const publicSnap = await publicProductRef.get();
    if (publicSnap.exists) {
      await publicProductRef.update(updateData);
    }

    return res.json({ ok: true });
  } catch (error) {
    console.error("Update product error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to update product" });
  }
}

// DELETE /vendor/products/:productId
// DELETE /vendor/products/:productId
// DELETE /vendor/products/:productId
export async function deleteProduct(req: Request, res: Response) {
  try {
    const { productId } = req.params;
    if (!productId || typeof productId !== "string") {
      return res.status(400).json({ ok: false, message: "Invalid productId" });
    }

    // Fetch the product from vendorProductsFlat to get image URLs
    const productDoc = await adminDb.collection("vendorProductsFlat").doc(productId).get();
    if (!productDoc.exists) {
      return res.status(404).json({ ok: false, message: "Product not found" });
    }
    const productData = productDoc.data();
    const imageUrls: string[] = productData?.description?.images || [];

    // Delete each image from Cloudinary
    for (const url of imageUrls) {
      const publicId = extractPublicIdFromUrl(url);
      if (publicId) {
        await deleteImage(publicId);
        console.log(`Deleted image ${publicId} from Cloudinary`);
      }
    }

    // 1. Delete from vendorProductsFlat
    await adminDb.collection("vendorProductsFlat").doc(productId).delete();

    // 2. Also delete from publicProducts if it exists (already approved)
    const publicProductRef = adminDb.collection("publicProducts").doc(productId);
    const publicSnap = await publicProductRef.get();
    if (publicSnap.exists) {
      // Optionally also delete Cloudinary images from public product if they differ (usually same URLs)
      await publicProductRef.delete();
    }

    return res.json({ ok: true, message: "Product deleted successfully" });
  } catch (error) {
    console.error("Delete product error:", error);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to delete product" });
  }
}

// Vendor: generate OTP for an assigned order
export async function generateOrderOtp(req: Request, res: Response) {
  let { orderId } = req.params;
  if (Array.isArray(orderId)) orderId = orderId[0];
  const vendorUid = (req.user as any).uid;

  if (!orderId)
    return res.status(400).json({ ok: false, message: "orderId required" });

  try {
    const snapshot = await adminDb
      .collectionGroup("orders")
      .where("orderId", "==", orderId)
      .get();
    if (snapshot.empty)
      return res.status(404).json({ ok: false, message: "Order not found" });
    const orderDoc = snapshot.docs[0];
    if (!orderDoc) {
      return res
        .status(404)
        .json({ ok: false, message: "Order document missing" });
    }
    const orderData = orderDoc.data();

    if (orderData.vendorUid !== vendorUid)
      return res.status(403).json({ ok: false, message: "Not your order" });
    if (orderData.status !== "ASSIGNED")
      return res
        .status(400)
        .json({ ok: false, message: "Order not ready for OTP" });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiry = Date.now() + 10 * 60 * 1000;
    const updates = {
      otp,
      otpExpiry: expiry,
      status: "OTP_READY",
      updatedAt: Date.now(),
    };

    // Update global
    await orderDoc.ref.update(updates);
    // Update user's subcollection
    const buyerUid = orderData.buyerUid;
    if (buyerUid) {
      const userOrderRef = adminDb
        .collection("users")
        .doc(buyerUid)
        .collection("orders")
        .doc(orderId);
      await userOrderRef.update(updates);
    }

    const deliveryBoyId = orderData.deliveryBoyId;
    if (deliveryBoyId) {
      await sendDeliveryBoyNotification(
        deliveryBoyId,
        "🔐 Order OTP Ready",
        `OTP for order ${orderId} is ${otp}. Please share with the vendor.`,
        { orderId, otp, status: "OTP_READY" },
      );
    }

    return res.json({ ok: true, otp });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ ok: false, message: "Failed to generate OTP" });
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
      return res
        .status(404)
        .json({ ok: false, message: "Order document not found" });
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
    return res.json({
      ok: true,
      message: "OTP verified, order out for delivery",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: "Failed to verify OTP" });
  }
}

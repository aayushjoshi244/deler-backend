import { Router } from "express";
import { getVendorOrders, acceptVendorOrder, getVendorProfile, updateVendorProfile, updateVendorBank, updateVendorGst, updateVendorStore, getVendorProducts, createProduct, updateProduct, deleteProduct, uploadProductImages, generateOrderOtp, verifyOrderOtp } from "../controllers/vendor.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const vendorRouter = Router();

vendorRouter.get("/orders", requireAuth, getVendorOrders);
vendorRouter.patch("/orders/:orderId/accept", requireAuth, acceptVendorOrder);
vendorRouter.get("/profile", requireAuth, getVendorProfile);
vendorRouter.put("/profile", requireAuth, updateVendorProfile);
vendorRouter.put("/bank", requireAuth, updateVendorBank);
vendorRouter.put("/gst", requireAuth, updateVendorGst);
vendorRouter.put("/store", requireAuth, updateVendorStore);
vendorRouter.get("/products", requireAuth, getVendorProducts);
vendorRouter.post("/products", requireAuth, uploadProductImages, createProduct);
vendorRouter.put("/products/:productId", requireAuth, uploadProductImages, updateProduct);
vendorRouter.delete("/products/:productId", requireAuth, deleteProduct);
vendorRouter.post("/orders/:orderId/generate-otp", requireAuth, generateOrderOtp);
vendorRouter.post("/orders/:orderId/verify-otp", requireAuth, verifyOrderOtp);
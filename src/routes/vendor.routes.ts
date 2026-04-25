import { Router } from "express";
import { getVendorOrders, acceptVendorOrder, getVendorProfile, updateVendorProfile, updateVendorBank, updateVendorGst, updateVendorStore } from "../controllers/vendor.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const vendorRouter = Router();

vendorRouter.get("/orders", requireAuth, getVendorOrders);
vendorRouter.patch("/orders/:orderId/accept", requireAuth, acceptVendorOrder);
vendorRouter.get("/profile", requireAuth, getVendorProfile);
vendorRouter.put("/profile", requireAuth, updateVendorProfile);
vendorRouter.put("/bank", requireAuth, updateVendorBank);
vendorRouter.put("/gst", requireAuth, updateVendorGst);
vendorRouter.put("/store", requireAuth, updateVendorStore);
import { Router } from "express";
import {
    getVendorOrders,
    acceptVendorOrder,
} from "../controllers/adminOrders.controller.js"

export const vendorRouter = Router();

vendorRouter.get("/orders", getVendorOrders)
vendorRouter.patch("/orders/:orderId/accept", acceptVendorOrder)
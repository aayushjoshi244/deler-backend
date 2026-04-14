import { Router } from "express";
import {
  getAdminOrder,
  listAdminOrders,
  updateAdminOrderStatus,
  assignDeliveryBoy,
} from "../controllers/adminOrders.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireRole } from "../middleware/requireRole.js";

export const adminOrdersRouter = Router();

// adminOrdersRouter.use(requireAuth, requireRole("admin"));

adminOrdersRouter.get("/", listAdminOrders);
adminOrdersRouter.get("/:userId/:orderId", getAdminOrder);
adminOrdersRouter.patch("/:userId/:orderId/status", updateAdminOrderStatus);
adminOrdersRouter.patch("/:orderId/assign", assignDeliveryBoy);
import { Router } from "express";
import {
  getDeliveryOrders,
  markDelivered,
  getAvailableOrders,
  claimOrder,
  getAssignedOrders
} from "../controllers/delivery.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const deliveryRouter = Router();
deliveryRouter.use(requireAuth);

deliveryRouter.get("/orders", getDeliveryOrders);
deliveryRouter.post("/orders/:orderId/deliver", markDelivered);
deliveryRouter.get("/orders/available", getAvailableOrders);
deliveryRouter.post("/orders/:orderId/claim", claimOrder);
deliveryRouter.get("/orders/assigned", getAssignedOrders);
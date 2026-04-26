import { Router } from "express";
import {
  getDeliveryOrders,
  markDelivered,
  getAvailableOrders,
  claimOrder,
  getAssignedOrders
} from "../controllers/delivery.controller.js";

export const deliveryRouter = Router();

deliveryRouter.get("/orders", getDeliveryOrders);
deliveryRouter.patch("/orders/:orderId/delivered", markDelivered);
deliveryRouter.get("/orders/available", getAvailableOrders);
deliveryRouter.post("/orders/:orderId/claim", claimOrder);
deliveryRouter.get("/orders/assigned", getAssignedOrders);
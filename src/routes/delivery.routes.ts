import { Router } from "express";
import {
  getDeliveryOrders,
  markDelivered,
} from "../controllers/delivery.controller.js";

export const deliveryRouter = Router();

deliveryRouter.get("/orders", getDeliveryOrders);
deliveryRouter.patch("/orders/:orderId/delivered", markDelivered);
import { Router } from "express";
import { createOrder, getUserOrders } from "../controllers/orders.controller.js"

export const ordersRouter = Router();

ordersRouter.post("/", createOrder);
ordersRouter.get("/", getUserOrders )

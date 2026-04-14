import { Router } from "express";
import { createOrder } from "../controllers/orders.controller.js"

export const ordersRouter = Router();

ordersRouter.post("/", createOrder);
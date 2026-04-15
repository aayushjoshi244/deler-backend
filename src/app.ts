import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { healthRouter } from "./routes/health.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { adminOrdersRouter } from "./routes/adminOrders.routes.js";
import { ordersRouter } from "./routes/orders.routes.js";
import { vendorRouter } from "./routes/vendor.routes.js";
import { deliveryRouter } from "./routes/delivery.routes.js";

export const app = express();

app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true
  })
);

app.use(express.json({ limit: "2mb" }));

app.get("/", (_req, res) => {
  res.json({
    ok: true,
    message: "Deler backend is running"
  });
});

app.use("/health", healthRouter);
app.use("/auth", authRouter);
app.use("/admin/orders", adminOrdersRouter);
app.use("/orders", ordersRouter)
app.use("/vendor", vendorRouter)
app.use("/delivery", deliveryRouter)
app.use(errorHandler);
import cors from "cors";
import express, { Request, Response, NextFunction } from "express"; // ✅ added Request, Response, NextFunction
import { env } from "./config/env.js";
import { healthRouter } from "./routes/health.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { adminOrdersRouter } from "./routes/adminOrders.routes.js";
import { ordersRouter } from "./routes/orders.routes.js";
import { vendorRouter } from "./routes/vendor.routes.js";
import { deliveryRouter } from "./routes/delivery.routes.js";
import { userRouter } from "./routes/user.routes.js";
import { addressRouter } from "./routes/address.routes.js";
import { bannerRouter } from "./routes/banner.routes.js";
import adminRouter from "./routes/admin.routes.js";

export const app = express();

app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true
  })
);

app.use(express.json({ limit: "2mb" }));

// ✅ Error-handling middleware for malformed JSON
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof SyntaxError && 'body' in err && (err as any).status === 400) {
    console.error("Malformed JSON:", err.body);
    return res.status(400).json({ ok: false, message: "Invalid JSON payload" });
  }
  next(err);
});

app.get("/", (_req, res) => {
  res.json({
    ok: true,
    message: "Deler backend is running"
  });
});

app.use("/health", healthRouter);
app.use("/admin", adminRouter)
app.use("/auth", authRouter);
app.use("/admin/orders", adminOrdersRouter);
app.use("/orders", ordersRouter);
app.use("/vendor", vendorRouter);
app.use("/delivery", deliveryRouter);
app.use("/user", userRouter);
app.use("/addresses", addressRouter);
app.use("/banners", bannerRouter);
app.use(errorHandler);
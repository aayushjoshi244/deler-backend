import { Router } from "express";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { approveProduct, rejectProduct, releasePayment } from "../controllers/admin.controller.js";

const adminRouter = Router();
adminRouter.patch("/products/:productId/approve", requireAdmin, approveProduct);
adminRouter.delete("/products/:productId/reject", requireAdmin, rejectProduct);
adminRouter.post("/orders/:orderId/release-payment", requireAdmin, releasePayment);
export default adminRouter;
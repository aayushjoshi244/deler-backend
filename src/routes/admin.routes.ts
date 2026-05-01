import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";  // ✅ add this import
import { requireAdmin } from "../middleware/requireAdmin.js";
import { approveProduct, rejectProduct, releasePayment } from "../controllers/admin.controller.js";

const adminRouter = Router();

// ✅ Now requireAuth first, then requireAdmin
adminRouter.patch("/products/:productId/approve", requireAuth, requireAdmin, approveProduct);
adminRouter.delete("/products/:productId/reject", requireAuth, requireAdmin, rejectProduct);
adminRouter.post("/orders/:orderId/release-payment", requireAuth, requireAdmin, releasePayment);

export default adminRouter;
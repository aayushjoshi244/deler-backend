import { Router } from "express";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { approveProduct, rejectProduct } from "../controllers/admin.controller.js";

const adminRouter = Router();
adminRouter.patch("/products/:productId/approve", requireAdmin, approveProduct);
adminRouter.delete("/products/:productId/reject", requireAdmin, rejectProduct);
export default adminRouter;
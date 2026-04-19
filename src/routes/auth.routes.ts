import { Router } from "express";
import { getMe, registerFcmToken } from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const authRouter = Router();

authRouter.get("/me", requireAuth, getMe);
authRouter.post("/fcm-token", requireAuth, registerFcmToken)
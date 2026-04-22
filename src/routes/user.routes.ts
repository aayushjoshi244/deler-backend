import { Router } from "express";
import { getUserProfile, updateUserProfile, uploadProfilePhoto } from "../controllers/user.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { upload } from "../middleware/upload.js";
export const userRouter = Router();

userRouter.get("/profile", requireAuth, getUserProfile);
userRouter.put("/profile", requireAuth, updateUserProfile);
userRouter.post("/profile/photo", requireAuth, upload.single("photo"), uploadProfilePhoto);
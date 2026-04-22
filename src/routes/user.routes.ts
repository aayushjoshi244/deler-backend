import { Router } from "express";
import { deleteProfilePhoto, getUserProfile, updateProfilePhoto, updateUserProfile } from "../controllers/user.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const userRouter = Router();

userRouter.get("/profile", requireAuth, getUserProfile);
userRouter.put("/profile", requireAuth, updateUserProfile);
userRouter.patch("/profile/photo", requireAuth, updateProfilePhoto)
userRouter.delete("/profile/photo", requireAuth, deleteProfilePhoto);
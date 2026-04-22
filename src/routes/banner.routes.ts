import { Router } from "express";
import { getBanners } from "../controllers/banner.controller.js";

export const bannerRouter = Router();
bannerRouter.get("/", getBanners);
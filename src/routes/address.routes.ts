import { Router } from "express";
import{
    getAddresses,
    addAddress,
    updateAddress,
    deleteAddress,
    setSelectedAddress
} from "../controllers/address.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const addressRouter = Router();

addressRouter.get("/", requireAuth, getAddresses);
addressRouter.post("/", requireAuth, addAddress);
addressRouter.put("/:addressId", requireAuth, updateAddress);
addressRouter.delete("/:addressId", requireAuth, deleteAddress);
addressRouter.patch("/selected", requireAuth, setSelectedAddress);
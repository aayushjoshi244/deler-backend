import type { NextFunction, Request, Response } from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { verifySupabaseAccessToken } from "../lib/auth.js";
import type { AppRole } from "../types/auth.js";

type AppUserDoc = {
  role: AppRole;
  userId?: string;
  vendorUid?: string;
  deliveryUid?: string;
  adminUid?: string;
  isActive?: boolean;
};

function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;

  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token) return null;

  return token;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const token = getBearerToken(req);

    if (!token) {
      return res.status(401).json({
        ok: false,
        message: "Missing bearer token"
      });
    }

    const verified = await verifySupabaseAccessToken(token);

    const appUserRef = adminDb.collection("appUsers").doc(verified.sub);
    const appUserSnap = await appUserRef.get();

    if (!appUserSnap.exists) {
      return res.status(403).json({
        ok: false,
        message: "App user mapping not found"
      });
    }

    const appUser = appUserSnap.data() as AppUserDoc;

    if (!appUser.isActive) {
      return res.status(403).json({
        ok: false,
        message: "User is inactive"
      });
    }

    req.user = {
      authUid: verified.sub,
      email: verified.email,
      role: appUser.role,
      appUser: {
        role: appUser.role,
        userId: appUser.userId,
        vendorUid: appUser.vendorUid,
        deliveryUid: appUser.deliveryUid,
        adminUid: appUser.adminUid,
        isActive: Boolean(appUser.isActive)
      }
    };

    return next();
  } catch (error) {
    console.error("Auth verification failed:", error);

    return res.status(401).json({
      ok: false,
      message: "Invalid or expired token"
    });
  }
}
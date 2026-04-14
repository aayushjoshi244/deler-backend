export type AppRole = "buyer" | "vendor" | "delivery" | "admin";

export interface AuthUser {
  authUid: string;
  email: string | null;
  role: AppRole;
  appUser: {
    role: AppRole;
    userId?: string;
    vendorUid?: string;
    deliveryUid?: string;
    adminUid?: string;
    isActive: boolean;
  };
}
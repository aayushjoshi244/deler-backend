export interface VendorAddress {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

export interface OrderDoc {
  buyerName?: string;
  buyerPhone?: string;
  buyerUid?: string;

  vendorUid?: string;

  // ✅ NEW (ADD THIS)
  vendorName?: string;
  vendorAddress?: VendorAddress;

  address?: {
    addressId?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
    label?: string;
  };

  items?: {
    productId?: string;
    name?: string;
    qty?: number;
    unitPrice?: number;
    image?: string;
    minOrderQty?: number;
  }[];

  total?: number;
  subtotal?: number;
  tax?: number;

  status?: string;
  paymentMethod?: string;

  createdAt?: number | unknown;
  updatedAt?: number | unknown;

  trackingId?: string;
  trackingLink?: string;

  cancelReason?: string;

  // ✅ DELIVERY FIELDS (confirm present)
  deliveryBoyId?: string;
  assignedAt?: number;
  deliveredAt?: number;

  // ✅ IMPORTANT
  orderId?: string;
}
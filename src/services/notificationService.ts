import { getMessaging } from 'firebase-admin/messaging';
import { adminDb } from '../lib/firebaseAdmin.js';

export async function sendOrderStatusNotification(buyerUid: string, orderId: string, status: string) {
  const tokensSnapshot = await adminDb.collection("users").doc(buyerUid).collection("fcmTokens").get();
  const tokens = tokensSnapshot.docs.map(doc => doc.data().token);
  if (tokens.length === 0) return;

  const message = {
    notification: {
      title: "Order Update",
      body: `Your order #${orderId.slice(-8)} is now ${status.toLowerCase()}.`,
    },
    data: {
      orderId: orderId,
      status: status,
      clickAction: "FLUTTER_NOTIFICATION_CLICK", // or "OPEN_ORDER_DETAIL" for Android
    },
    tokens: tokens,
  };

  await getMessaging().sendEachForMulticast(message);
}
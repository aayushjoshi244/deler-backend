import { getMessaging } from 'firebase-admin/messaging';
import { adminDb } from '../lib/firebaseAdmin.js';

export async function sendOrderStatusNotification(buyerUid: string, orderId: string, status: string) {
  try {
    const tokensSnapshot = await adminDb.collection("users").doc(buyerUid).collection("fcmTokens").get();
    const tokens = tokensSnapshot.docs.map(doc => doc.data().token);
    if (tokens.length === 0) {
      console.log(`No FCM tokens for user ${buyerUid}`);
      return;
    }

    const message = {
      notification: {
        title: "Order Update",
        body: `Your order #${orderId.slice(-8)} is now ${status.toLowerCase()}.`,
      },
      data: {
        orderId: orderId,
        status: status,
      },
      tokens: tokens,
    };

    const response = await getMessaging().sendEachForMulticast(message);
    console.log(`Sent notification to ${response.successCount} devices`);
  } catch (error) {
    console.error("Failed to send FCM notification:", error);
    // Do not throw – we don't want to break the API response
  }
}
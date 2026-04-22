import { getMessaging } from 'firebase-admin/messaging';
import { adminDb } from '../lib/firebaseAdmin.js';

export async function sendOrderStatusNotification(buyerUid: string, orderId: string, status: string) {
  try {
    const tokensSnapshot = await adminDb.collection("users").doc(buyerUid).collection("fcmTokens").get();
    const tokens = tokensSnapshot.docs.map(doc => doc.data().token);
    console.log(`Found ${tokens.length} FCM tokens for user ${buyerUid}`);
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
    if (response.failureCount > 0) {
      console.error("Failed sends:", response.responses.filter(r => !r.success).map(r => r.error));
    }
  } catch (error) {
    console.error("Failed to send FCM notification:", error);
  }
}
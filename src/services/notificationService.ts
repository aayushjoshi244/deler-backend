import { getMessaging } from "firebase-admin/messaging";
import { adminDb } from "../lib/firebaseAdmin.js";

export async function sendOrderStatusNotification(
  buyerUid: string,
  orderId: string,
  status: string,
  customBody?: string   
) {
  try {
    const tokensSnapshot = await adminDb
      .collection("users")
      .doc(buyerUid)
      .collection("fcmTokens")
      .get();
    const tokens = tokensSnapshot.docs.map((doc) => doc.data().token);
    console.log(`Found ${tokens.length} FCM tokens for user ${buyerUid}`);
    if (tokens.length === 0) {
      console.log(`No FCM tokens for user ${buyerUid}`);
      return;
    }

    // Use customBody if provided, otherwise fallback to default
    const body = customBody || `Your order #${orderId.slice(-8)} is now ${status.toLowerCase()}.`;
    const title = "Order Update";

    const message = {
      notification: { title, body },
      data: {
        orderId: orderId,
        status: status,
      },
      tokens: tokens,
    };

    const response = await getMessaging().sendEachForMulticast(message);
    console.log(`Sent notification to ${response.successCount} devices`);
    if (response.failureCount > 0) {
      console.error(
        "Failed sends:",
        response.responses.filter((r) => !r.success).map((r) => r.error),
      );
    }
  } catch (error) {
    console.error("Failed to send FCM notification:", error);
  }
}

export async function sendVendorNotification(
  vendorUid: string,
  title: string,
  body: string,
  data: Record<string, string> = {}
) {
  try {
    const tokensSnapshot = await adminDb
      .collection("vendors")
      .doc(vendorUid)
      .collection("private")
      .doc("fcm")
      .collection("tokens")
      .get();

    const tokens = tokensSnapshot.docs.map(doc => doc.id);

    if (tokens.length === 0) {
      console.log(`No FCM tokens found for vendor ${vendorUid}`);
      return;
    }

    const message = {
      notification: { title, body },
      data: { ...data, type: "vendor_notification" },
      tokens: tokens,
    };

    const response = await getMessaging().sendEachForMulticast(message);
    console.log(`Sent vendor notification to ${response.successCount} devices`);

    // Clean up invalid tokens
    if (response.failureCount > 0) {
      for (let i = 0; i < response.responses.length; i++) {
        const sendResponse = response.responses[i];
        if (sendResponse && !sendResponse.success) {
          const invalidToken = tokens[i];
          if (invalidToken) {
            await adminDb
              .collection("vendors")
              .doc(vendorUid)
              .collection("private")
              .doc("fcm")
              .collection("tokens")
              .doc(invalidToken)
              .delete();
            console.log(`Removed invalid token: ${invalidToken}`);
          }
        }
      }
    }
  } catch (error) {
    console.error("Failed to send vendor FCM notification:", error);
  }
}

export async function sendDeliveryBoyNotification(
  deliveryBoyId: string,
  title: string,
  body: string,
  data: Record<string, string> = {},
) {
  try {
    const tokensSnapshot = await adminDb
      .collection("deliveryBoys")
      .doc(deliveryBoyId)
      .collection("private")
      .doc("fcm")
      .collection("tokens")
      .get();

    const tokens = tokensSnapshot.docs.map(doc => doc.id);

    if (tokens.length === 0) return;

    const message = {
      notification: { title, body },
      data: { ...data, type: "delivery_notification" },
      tokens: tokens,
    };

    const response = await getMessaging().sendEachForMulticast(message);
    console.log(
      `Sent delivery boy notification to ${response.successCount} devices`,
    );
    if (response.failureCount > 0) {
      console.error(
        "Failed sends:",
        response.responses.filter((r) => !r.success).map((r) => r.error),
      );
      // optional: clean up invalid tokens
      for (let i = 0; i < response.responses.length; i++) {
        const sendResponse = response.responses[i];
        if (sendResponse && !sendResponse.success) {
          const invalidToken = tokens[i];
          if (invalidToken) {
            await adminDb
              .collection("deliveryBoys")
              .doc(deliveryBoyId)
              .collection("private")
              .doc("fcm")
              .collection("tokens")
              .doc(invalidToken)
              .delete();
            console.log(`Removed invalid token: ${invalidToken}`);
          }
        }
      }
    }
  } catch (error) {
    console.error("Failed to send delivery boy FCM notification:", error);
  }
}

export async function sendToAllDeliveryBoys(
  title: string,
  body: string,
  data: Record<string, string> = {},
) {
  try {
    // Get all delivery boy UIDs
    const deliveryBoysSnapshot = await adminDb.collection("deliveryBoys").get();
    let allTokens: string[] = [];
    for (const doc of deliveryBoysSnapshot.docs) {
      const tokensSnapshot = await adminDb
        .collection("deliveryBoys")
        .doc(doc.id)
        .collection("private")
        .doc("fcm")
        .collection("tokens")
        .get();
      const tokens = tokensSnapshot.docs.map(tokenDoc => tokenDoc.id);
      allTokens.push(...tokens);
    }
    if (allTokens.length === 0) return;

    // Send in batches of 500
    for (let i = 0; i < allTokens.length; i += 500) {
      const batchTokens = allTokens.slice(i, i + 500);
      const message = {
        notification: { title, body },
        data: { ...data, type: "delivery_broadcast" },
        tokens: batchTokens,
      };
      const response = await getMessaging().sendEachForMulticast(message);
      console.log(`Sent broadcast to ${response.successCount} delivery boys`);
      console.log(`Found ${allTokens.length} total tokens for broadcast:`, allTokens);
      // optional: clean up invalid tokens from all delivery boys (more complex, maybe skip)
    }
  } catch (error) {
    console.error("Failed to broadcast to delivery boys:", error);
  }
}

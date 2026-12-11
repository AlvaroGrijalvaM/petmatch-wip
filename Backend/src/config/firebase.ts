import admin from "firebase-admin";
import fs from "fs";
import path from "path";
import { env } from "./env";

let messaging: admin.messaging.Messaging | null = null;

try {
  let serviceAccount: admin.ServiceAccount | null = null;

  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON) as admin.ServiceAccount;
  } else if (env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    const resolved = path.resolve(env.FIREBASE_SERVICE_ACCOUNT_PATH);
    if (fs.existsSync(resolved)) {
      serviceAccount = JSON.parse(fs.readFileSync(resolved, "utf-8")) as admin.ServiceAccount;
    }
  }

  if (serviceAccount) {
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    }
    messaging = admin.messaging();
    console.log("✅ Firebase Admin (FCM) inicializado correctamente.");
  } else {
    console.warn("⚠️ Firebase Admin no configurado. Las notificaciones push se registrarán pero no se enviarán por FCM.");
  }
} catch (error) {
  console.error("❌ Error inicializando Firebase Admin:", error);
}

export const fcmMessaging = messaging;

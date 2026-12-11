import { fcmMessaging } from "../config/firebase";
import { supabaseAdmin } from "../config/supabase";

export interface PushPayload {
  userId: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

/**
 * Envía una notificación push por Firebase Cloud Messaging a todos los dispositivos
 * Android activos del usuario (RF-58, R-04, RNF-04).
 */
export async function sendPushToUser(payload: PushPayload): Promise<boolean> {
  const { data: devices, error } = await supabaseAdmin
    .from("dispositivos_push")
    .select("id, token_fcm")
    .eq("usuario_id", payload.userId)
    .eq("activo", true);

  if (error) {
    console.error("❌ Error consultando dispositivos_push:", error.message);
    return false;
  }

  if (!devices || devices.length === 0) {
    // El usuario no tiene dispositivos registrados; no bloquea el flujo
    return true;
  }

  if (!fcmMessaging) {
    console.log(`📲 [FCM Simulado] Usuario ${payload.userId}: "${payload.title}" - ${payload.body}`);
    return true;
  }

  const tokens = devices.map((d) => d.token_fcm);
  const stringData: Record<string, string> = {};
  if (payload.data) {
    for (const [k, v] of Object.entries(payload.data)) {
      stringData[k] = typeof v === "string" ? v : JSON.stringify(v);
    }
  }

  try {
    const response = await fcmMessaging.sendEachForMulticast({
      tokens,
      notification: {
        title: payload.title,
        body: payload.body,
      },
      data: stringData,
      android: {
        priority: "high",
      },
    });

    // Desactivar tokens expirados o no registrados
    const invalidIds: string[] = [];
    response.responses.forEach((res, idx) => {
      if (!res.success && res.error) {
        const code = res.error.code;
        if (
          code === "messaging/registration-token-not-registered" ||
          code === "messaging/invalid-registration-token"
        ) {
          invalidIds.push(devices[idx].id);
        }
      }
    });

    if (invalidIds.length > 0) {
      await supabaseAdmin.from("dispositivos_push").update({ activo: false }).in("id", invalidIds);
    }

    return response.successCount > 0 || invalidIds.length === tokens.length;
  } catch (err) {
    console.error("❌ Error enviando push FCM:", err);
    return false;
  }
}

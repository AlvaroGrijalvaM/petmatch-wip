import { supabaseAdmin } from "../config/supabase";
import { sendTransactionalEmail } from "./email.service";
import { sendPushToUser } from "./fcm.service";
import type { TipoNotificacion } from "../types/database";

interface PendingNotificationRow {
  id: string;
  usuario_id: string;
  canal: "push" | "correo" | "panel";
  tipo: TipoNotificacion;
  titulo: string;
  cuerpo: string;
  datos: Record<string, unknown> | null;
}

/**
 * Procesa la cola de notificaciones pendientes de envío por canal 'push' y 'correo'
 * cuya fecha programada ya se cumplió (RF-42, RF-57, RF-58, RF-64, RNF-04, RNF-30).
 * Soporta todos los tipos de notificación del SRS v1.1 incluyendo citas, hitos, donaciones y solicitudes.
 */
export async function dispatchPendingNotifications(): Promise<number> {
  const nowIso = new Date().toISOString();

  const { data: pending, error } = await supabaseAdmin
    .from("notificaciones")
    .select("id, usuario_id, canal, tipo, titulo, cuerpo, datos")
    .in("canal", ["push", "correo"])
    .is("enviada_en", null)
    .is("cancelada_en", null)
    .lte("programada_para", nowIso)
    .order("programada_para", { ascending: true })
    .limit(50);

  if (error) {
    console.error("❌ Error consultando notificaciones pendientes:", error.message);
    return 0;
  }

  if (!pending || pending.length === 0) {
    return 0;
  }

  let sentCount = 0;

  for (const notif of pending as PendingNotificationRow[]) {
    let delivered = false;

    if (notif.canal === "push") {
      const payloadData: Record<string, unknown> = {
        tipo: notif.tipo,
        ...(notif.datos ?? {}),
      };

      delivered = await sendPushToUser({
        userId: notif.usuario_id,
        title: notif.titulo,
        body: notif.cuerpo,
        data: payloadData,
      });
    } else if (notif.canal === "correo") {
      const { data: userRes, error: userErr } = await supabaseAdmin.auth.admin.getUserById(notif.usuario_id);
      if (!userErr && userRes.user?.email) {
        delivered = await sendTransactionalEmail({
          to: userRes.user.email,
          subject: notif.titulo,
          text: notif.cuerpo,
        });
      }
    }

    if (delivered) {
      await supabaseAdmin
        .from("notificaciones")
        .update({ enviada_en: new Date().toISOString() })
        .eq("id", notif.id);
      sentCount++;
    }
  }

  return sentCount;
}


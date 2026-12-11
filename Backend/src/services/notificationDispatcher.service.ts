import { supabaseAdmin } from "../config/supabase";
import { sendTransactionalEmail } from "./email.service";
import { sendPushToUser } from "./fcm.service";

/**
 * Procesa la cola de notificaciones pendientes de envío por canal 'push' y 'correo'
 * cuya fecha programada ya se cumplió (RF-42, RF-57, RF-58, RF-64).
 */
export async function dispatchPendingNotifications(): Promise<number> {
  const nowIso = new Date().toISOString();

  const { data: pending, error } = await supabaseAdmin
    .from("notificaciones")
    .select("id, usuario_id, canal, titulo, cuerpo, datos")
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

  for (const notif of pending) {
    let delivered = false;

    if (notif.canal === "push") {
      delivered = await sendPushToUser({
        userId: notif.usuario_id,
        title: notif.titulo,
        body: notif.cuerpo,
        data: (notif.datos as Record<string, unknown>) ?? {},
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

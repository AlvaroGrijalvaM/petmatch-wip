import { supabase } from "@/lib/supabaseClient";
import type { NotificacionPanelRow, RolUsuario } from "@/types/database";

export async function fetchPanelNotifications(userId: string): Promise<NotificacionPanelRow[]> {
  const { data, error } = await supabase
    .from("notificaciones")
    .select("id, usuario_id, canal, tipo, titulo, cuerpo, datos, leida_en, creado_en")
    .eq("usuario_id", userId)
    .eq("canal", "panel")
    .is("cancelada_en", null)
    .order("creado_en", { ascending: false })
    .limit(30);

  if (error) {
    throw new Error("No se pudieron cargar tus notificaciones.");
  }

  return ((data ?? []) as NotificacionPanelRow[]).map((row) => ({
    ...row,
    datos: row.datos && typeof row.datos === "object" ? row.datos : {},
  }));
}

export async function markNotificationAsRead(notificationId: string): Promise<void> {
  const { error } = await supabase
    .from("notificaciones")
    .update({ leida_en: new Date().toISOString() })
    .eq("id", notificationId)
    .is("leida_en", null);

  if (error) {
    throw new Error("No se pudo marcar la notificación como leída.");
  }
}

export async function markAllNotificationsAsRead(userId: string): Promise<void> {
  const { error } = await supabase
    .from("notificaciones")
    .update({ leida_en: new Date().toISOString() })
    .eq("usuario_id", userId)
    .eq("canal", "panel")
    .is("leida_en", null)
    .is("cancelada_en", null);

  if (error) {
    throw new Error("No se pudieron marcar las notificaciones como leídas.");
  }
}

function getStringField(datos: Record<string, unknown>, key: string): string | null {
  const value = datos[key];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

export function resolveNotificationHref(
  notif: NotificacionPanelRow,
  rol: RolUsuario | null
): string | null {
  const datos = notif.datos ?? {};
  const refugioId = getStringField(datos, "refugio_id");
  const solicitudId = getStringField(datos, "solicitud_id");

  switch (notif.tipo) {
    case "nueva_solicitud_refugio":
      return refugioId ? `/admin/solicitudes/${refugioId}` : "/admin/solicitudes";

    case "solicitud_refugio_resuelta":
      if (rol === "admin_refugio") {
        return "/refugio/inicio";
      }
      return "/mi-solicitud";

    case "nueva_solicitud_adopcion":
      return solicitudId ? `/refugio/adopciones/${solicitudId}` : "/refugio/adopciones";

    case "hito_vencido":
      return "/refugio/adopciones/seguimiento";

    case "donacion_recibida":
      return "/refugio/donaciones";

    case "entrevista_confirmada":
    case "entrevista_cambio_solicitado":
    case "entrevista_sin_resultado":
      return "/refugio/entrevistas/agenda";

    case "solicitud_adopcion_resuelta":
    case "contrato_disponible":
    case "entrevista_agendada":
    case "entrevista_cancelada":
    case "recordatorio_hito":
    case "donacion_confirmada":
    case "apadrinamiento_cancelado":
      return rol === "super_admin"
        ? "/admin/inicio"
        : rol === "admin_refugio"
          ? "/refugio/inicio"
          : null;

    default:
      return null;
  }
}

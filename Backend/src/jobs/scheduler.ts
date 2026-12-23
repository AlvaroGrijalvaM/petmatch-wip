import cron from "node-cron";
import { supabaseAdmin } from "../config/supabase";
import { dispatchPendingNotifications } from "../services/notificationDispatcher.service";
import type { ScheduledTaskStats } from "../types/database";

let isDispatcherRunning = false;
let isMaintenanceRunning = false;

/**
 * Inicia las tareas programadas del servidor (R-07, RNF-04, RNF-24):
 * - Despacho de notificaciones push (FCM) y correos (SMTP) cada minuto.
 * - Ejecución de `ejecutar_tareas_programadas()` cada 5 minutos (hitos, recordatorios, expiración de donaciones y alertas 48h).
 */
export function startScheduler(): void {
  // 1. Cada minuto: despachar notificaciones push y correos cuya hora ya llegó (RNF-04 <= 60s)
  cron.schedule("* * * * *", async () => {
    if (isDispatcherRunning) return;
    isDispatcherRunning = true;
    try {
      const sent = await dispatchPendingNotifications();
      if (sent > 0) {
        console.log(`📨 Despachadas ${sent} notificaciones pendientes.`);
      }
    } catch (err) {
      console.error("❌ Error en despachador de notificaciones:", err);
    } finally {
      isDispatcherRunning = false;
    }
  });

  // 2. Cada 5 minutos: evaluar hitos, recordatorios, vencimientos, alertas 48h y expiración de donaciones
  cron.schedule("*/5 * * * *", async () => {
    if (isMaintenanceRunning) return;
    isMaintenanceRunning = true;
    try {
      const { data, error } = await supabaseAdmin.rpc("ejecutar_tareas_programadas");
      if (error) {
        console.error("❌ Error en ejecutar_tareas_programadas:", error.message);
      } else if (data && Array.isArray(data) && data.length > 0) {
        const stats = data[0] as ScheduledTaskStats;
        const total =
          (stats.hitos_disponibles ?? 0) +
          (stats.recordatorios_hito ?? 0) +
          (stats.hitos_vencidos ?? 0) +
          (stats.donaciones_expiradas ?? 0) +
          (stats.entrevistas_alerta_sin_res ?? 0);
        if (total > 0) {
          console.log("🕒 Tareas programadas ejecutadas:", stats);
        }
      }
    } catch (err) {
      console.error("❌ Error inesperado en cron de mantenimiento:", err);
    } finally {
      isMaintenanceRunning = false;
    }
  });

  console.log("⏰ Programador de tareas (Cron) iniciado correctamente.");
}


import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { supabaseAdmin } from "../config/supabase";
import { AppError } from "../middlewares/errorHandler";
import { dispatchPendingNotifications } from "../services/notificationDispatcher.service";
import type { ScheduledTaskStats } from "../types/database";

const deviceTokenSchema = z.object({
  tokenFcm: z.string().min(10, "Token FCM inválido"),
  plataforma: z.literal("android").default("android"),
});

/**
 * RF-58, R-04: Registra o reactiva el token FCM del teléfono Android del usuario.
 */
export async function registerPushDevice(req: Request, res: Response, next: NextFunction) {
  try {
    const body = deviceTokenSchema.parse(req.body);
    const userId = req.user!.id;

    const { error } = await supabaseAdmin.from("dispositivos_push").upsert(
      {
        usuario_id: userId,
        token_fcm: body.tokenFcm,
        plataforma: body.plataforma,
        activo: true,
      },
      { onConflict: "token_fcm" }
    );

    if (error) {
      throw new AppError(`No se pudo registrar el dispositivo: ${error.message}`, 500);
    }

    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
}

/**
 * Desactiva el token FCM al cerrar sesión.
 */
export async function unregisterPushDevice(req: Request, res: Response, next: NextFunction) {
  try {
    const { tokenFcm } = z.object({ tokenFcm: z.string().min(10) }).parse(req.body);

    await supabaseAdmin
      .from("dispositivos_push")
      .update({ activo: false })
      .eq("usuario_id", req.user!.id)
      .eq("token_fcm", tokenFcm);

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

/**
 * Ejecuta manualmente el despachador de notificaciones y las tareas programadas (solo Super Admin).
 */
export async function triggerJobsManually(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data: cronStats, error } = await supabaseAdmin.rpc("ejecutar_tareas_programadas");
    if (error) {
      throw new AppError(`Error ejecutando tareas programadas: ${error.message}`, 500);
    }

    const dispatched = await dispatchPendingNotifications();
    const stats = (cronStats as ScheduledTaskStats[])?.[0] ?? null;

    res.json({
      ok: true,
      cronStats: stats,
      notificacionesDespachadas: dispatched,
    });
  } catch (err) {
    next(err);
  }
}


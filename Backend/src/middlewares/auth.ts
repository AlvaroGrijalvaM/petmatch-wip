import { NextFunction, Request, Response } from "express";
import { supabaseAdmin } from "../config/supabase";

export type UserRole = "super_admin" | "admin_refugio" | "representante" | "adoptante";

export interface AuthenticatedUser {
  id: string;
  email: string;
  rol: UserRole;
  nombre: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      accessToken?: string;
    }
  }
}

/**
 * Valida el token JWT de Supabase Auth y carga el rol real desde public.perfiles (RNF-06, RN-03).
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ error: "Token de autenticación requerido." });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: "Token inválido." });
      return;
    }

    const { data: userData, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !userData.user) {
      res.status(401).json({ error: "Sesión inválida o expirada (RNF-06)." });
      return;
    }

    // RN-08: Ninguna cuenta puede operar sin correo confirmado
    if (!userData.user.email_confirmed_at) {
      res.status(403).json({ error: "Debes confirmar tu correo electrónico antes de continuar (RN-08)." });
      return;
    }

    const { data: perfil, error: perfilError } = await supabaseAdmin
      .from("perfiles")
      .select("rol, nombre")
      .eq("id", userData.user.id)
      .single();

    if (perfilError || !perfil) {
      res.status(403).json({ error: "Perfil de usuario no encontrado." });
      return;
    }

    req.user = {
      id: userData.user.id,
      email: userData.user.email ?? "",
      rol: perfil.rol as UserRole,
      nombre: perfil.nombre,
    };
    req.accessToken = token;

    next();
  } catch (err) {
    next(err);
  }
}

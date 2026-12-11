import { NextFunction, Request, Response } from "express";
import type { UserRole } from "./auth";

/**
 * Restringe el acceso a la ruta según los roles permitidos (RF-07, RNF-07).
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "No autenticado." });
      return;
    }

    if (!allowedRoles.includes(req.user.rol)) {
      res.status(403).json({ error: "No tienes permisos suficientes para realizar esta acción." });
      return;
    }

    next();
  };
}

import { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ZodError } from "zod";
import { env } from "../config/env";

export class AppError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      res.status(400).json({ error: "Uno de los archivos supera el tamaño máximo de 5 MB (RF-09)." });
      return;
    }
    if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
      res.status(400).json({ error: "Se excedió la cantidad o el campo permitido de archivos (máximo 10 fotos)." });
      return;
    }
    res.status(400).json({ error: "No se pudieron procesar los archivos adjuntos." });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Datos de entrada inválidos.",
      details: err.flatten().fieldErrors,
    });
    return;
  }

  console.error("❌ Error interno no controlado:", err);
  res.status(500).json({
    error: "Error interno del servidor.",
    ...(env.NODE_ENV === "development" && err instanceof Error ? { detail: err.message } : {}),
  });
}

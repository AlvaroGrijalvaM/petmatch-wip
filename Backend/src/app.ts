import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { env } from "./config/env";
import { stripeWebhook } from "./controllers/stripe.controller";
import { errorHandler } from "./middlewares/errorHandler";
import apiRoutes from "./routes";

const app = express();

// Seguridad OWASP (R-10)
app.use(helmet());
app.set("trust proxy", 1);

app.use(
  cors({
    origin: env.NODE_ENV === "production" ? [env.WEB_URL] : true,
    credentials: true,
  })
);

// El webhook de Stripe requiere el cuerpo crudo (raw Buffer) ANTES de express.json()
app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), stripeWebhook);

// Limitador de peticiones (OWASP API Security Top 10)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas peticiones desde esta IP, intenta más tarde." },
});

app.use("/api", apiLimiter);
app.use(express.json({ limit: "1mb" }));

// Rutas de la API
app.use("/api", apiRoutes);

// Manejo de rutas inexistentes
app.use((_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada." });
});

// Manejador global de errores
app.use(errorHandler);

export default app;

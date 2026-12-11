import app from "./app";
import { env } from "./config/env";
import { startScheduler } from "./jobs/scheduler";

const server = app.listen(env.PORT, () => {
  console.log(`🚀 PetMatch Backend ejecutándose en http://localhost:${env.PORT} (${env.NODE_ENV})`);
  startScheduler();
});

process.on("SIGTERM", () => {
  console.log("🛑 Señal SIGTERM recibida. Cerrando servidor...");
  server.close(() => {
    console.log("Servidor cerrado.");
    process.exit(0);
  });
});

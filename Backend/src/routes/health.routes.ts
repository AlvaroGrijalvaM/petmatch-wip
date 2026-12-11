import { Router } from "express";
import { supabaseAdmin } from "../config/supabase";

const router = Router();

router.get("/", async (_req, res) => {
  const { error } = await supabaseAdmin.from("refugios").select("id").limit(1);
  res.json({
    status: error ? "degraded" : "ok",
    service: "petmatch-backend",
    version: "1.1.0",
    database: error ? error.message : "connected",
    timestamp: new Date().toISOString(),
  });
});

export default router;

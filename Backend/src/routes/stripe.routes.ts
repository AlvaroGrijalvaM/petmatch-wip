import { Router } from "express";
import {
  cancelSponsorship,
  createDonation,
  createSponsorship,
  getConnectStatus,
  startConnectOnboarding,
  unlinkConnect,
} from "../controllers/stripe.controller";
import { requireAuth } from "../middlewares/auth";
import { requireRole } from "../middlewares/roleGuard";

const router = Router();

// Stripe Connect Express (Admin de Refugio Activo - RF-47, RF-48)
router.post("/connect/onboarding", requireAuth, requireRole("admin_refugio"), startConnectOnboarding);
router.get("/connect/status", requireAuth, requireRole("admin_refugio"), getConnectStatus);
router.delete("/connect", requireAuth, requireRole("admin_refugio"), unlinkConnect);

// Donaciones y Apadrinamientos (Adoptante - RF-49, RF-50, RF-51)
router.post("/donations", requireAuth, requireRole("adoptante"), createDonation);
router.post("/sponsorships", requireAuth, requireRole("adoptante"), createSponsorship);
router.delete("/sponsorships/:id", requireAuth, requireRole("adoptante"), cancelSponsorship);

export default router;

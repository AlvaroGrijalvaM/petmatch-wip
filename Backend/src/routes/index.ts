import { Router } from "express";
import authRoutes from "./auth.routes";
import healthRoutes from "./health.routes";
import notificationsRoutes from "./notifications.routes";
import stripeRoutes from "./stripe.routes";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/stripe", stripeRoutes);
router.use("/notifications", notificationsRoutes);

export default router;

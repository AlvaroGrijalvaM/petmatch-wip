import { Router } from "express";
import {
  registerPushDevice,
  triggerJobsManually,
  unregisterPushDevice,
} from "../controllers/notifications.controller";
import { requireAuth } from "../middlewares/auth";
import { requireRole } from "../middlewares/roleGuard";

const router = Router();

router.post("/devices", requireAuth, registerPushDevice);
router.delete("/devices", requireAuth, unregisterPushDevice);
router.post("/dispatch", requireAuth, requireRole("super_admin"), triggerJobsManually);

export default router;

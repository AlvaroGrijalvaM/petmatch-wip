import { Router } from "express";
import multer from "multer";
import { getMe, registerShelter, submitShelterRequest } from "../controllers/auth.controller";
import { requireAuth } from "../middlewares/auth";
import { requireRole } from "../middlewares/roleGuard";

const router = Router();

const uploadShelterDocs = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB por archivo (RNF-12)
  },
}).fields([
  { name: "identification", maxCount: 1 },
  { name: "addressProof", maxCount: 1 },
  { name: "existenceProof", maxCount: 1 },
  { name: "photos", maxCount: 10 },
]);

router.post("/register-shelter", uploadShelterDocs, registerShelter);
router.post("/submit-shelter-request", requireAuth, requireRole("representante"), submitShelterRequest);
router.get("/me", requireAuth, getMe);

export default router;


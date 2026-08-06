// routes/mood.js
import { Router } from "express";
import { getMoodSurvey, submitMood } from "../controllers/mood.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();
router.get("/mood", requireAuth, getMoodSurvey);
router.post("/mood", requireAuth, submitMood);

export default router;

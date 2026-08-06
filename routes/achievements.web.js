import { Router } from "express";
import { renderAchievementsPage } from "../controllers/acheivements.controller.js";

const router = Router();
router.get("/achievements", renderAchievementsPage);

export default router;
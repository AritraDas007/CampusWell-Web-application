import { Router } from "express";
import { getAchievementById } from "../controllers/acheivements.controller.js";

const router = Router();
router.get("/achievements/:id", getAchievementById);

export default router;

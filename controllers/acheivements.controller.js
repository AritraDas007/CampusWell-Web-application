// controllers/achievements.js
import * as svc from "../services/acheivements.service.js";
import { runAllAchievementChecks } from "../services/achievement.unlocks.service.js";
import { computeAccountAge, tenureTier } from "../services/account.service.js";
import { computeLoginStreak } from "../services/streaks.service.js";

const getUserId = (req) =>
  req.session?.user_id ?? req.session?.user?.user_id ?? null;

export async function renderAchievementsPage(req, res, next) {
  try {
    const userId = getUserId(req);

    // Run unlockers before fetching list so Day 1 etc. applies immediately
    if (userId) {
      await runAllAchievementChecks(userId, { includeLogin: true });
    }

    // Service is user-aware and returns (ua.user_id IS NOT NULL) AS unlocked
    const [achievementsRaw, accountAge, loginStreak] = await Promise.all([
      svc.listAll(userId),
      computeAccountAge(userId),
      computeLoginStreak(userId),
    ]);

    // Sort: unlocked first, then points desc, then name asc
    const achievements = [...achievementsRaw].sort((a, b) => {
      if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
      if (b.points !== a.points) return b.points - a.points;
      return a.name.localeCompare(b.name);
    });

    const unlockedCount = achievements.filter(a => a.unlocked).length;
    const unlockedCodes = achievements.filter(a => a.unlocked).map(a => a.code);

    res.render("layout", {
      title: "Achievements",
      heading: "Achievements",
      active: "achievements",
      contentView: "achievements",
      contentData: {
        achievements,
        unlockedCodes,
        unlockedCount,
        accountAge,
        accountTenure: tenureTier(accountAge.days),
        loginStreak,
      },
    });
  } catch (err) {
    next(err);
  }
}

/** API: GET /api/achievements/:id — used by the modal */
export async function getAchievementById(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid achievement id" });
    }

    const userId = getUserId(req);
    const ach = await svc.findById(id, userId); // service returns `unlocked`
    if (!ach) return res.status(404).json({ error: "Achievement not found" });

    return res.json(ach);
  } catch (err) {
    next(err);
  }
}

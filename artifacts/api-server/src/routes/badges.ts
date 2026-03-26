import { Router } from "express";
import { pool } from "@workspace/db";
import { authenticateUser, AuthRequest } from "../middleware/auth";

const router = Router();
router.use(authenticateUser);

// GET /api/badges/mine
router.get("/mine", async (req: AuthRequest, res: any) => {
  const { rows } = await pool.query(
    `SELECT badge_key, badge_name, earned_at FROM user_badges WHERE user_id = $1 ORDER BY earned_at DESC`,
    [req.user!.id]
  );
  res.json(rows);
});

export default router;

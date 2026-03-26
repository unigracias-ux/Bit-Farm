import { Router } from "express";
import { pool } from "@workspace/db";
import { authenticateUser, AuthRequest } from "../middleware/auth";

const router = Router();
router.use(authenticateUser);

// GET /api/referrals/stats
router.get("/stats", async (req: AuthRequest, res: any) => {
  const userId = req.user!.id;
  const { rows } = await pool.query(
    `SELECT 
       COUNT(*) as total_referrals,
       COALESCE(SUM(commission_amt), 0) as total_earned,
       8.00 as commission_rate
     FROM referrals WHERE referrer_id = $1`,
    [userId]
  );
  res.json(rows[0]);
});

// GET /api/referrals/network
router.get("/network", async (req: AuthRequest, res: any) => {
  const userId = req.user!.id;
  const { rows } = await pool.query(
    `SELECT u.full_name, u.phone, u.created_at as joined_at,
            r.commission_amt, r.status,
            mt.name as machine_name, mt.icon
     FROM referrals r
     JOIN users u ON u.id = r.referred_id
     LEFT JOIN user_machines um ON um.id = r.machine_id
     LEFT JOIN machine_tiers mt ON mt.id = um.tier_id
     WHERE r.referrer_id = $1
     ORDER BY r.created_at DESC`,
    [userId]
  );
  res.json(rows);
});

// GET /api/referrals/leaderboard
router.get("/leaderboard", async (req: any, res: any) => {
  const { rows } = await pool.query(
    `SELECT u.full_name, 
            COUNT(r.id) as referral_count,
            COALESCE(SUM(r.commission_amt), 0) as total_earned
     FROM referrals r
     JOIN users u ON u.id = r.referrer_id
     WHERE r.created_at >= NOW() - INTERVAL '7 days'
     GROUP BY u.id, u.full_name
     ORDER BY total_earned DESC
     LIMIT 10`
  );
  res.json(rows);
});

export default router;

import { Router } from "express";
import { pool } from "@workspace/db";
import { authenticateUser, AuthRequest } from "../middleware/auth";
import { body, validationResult } from "express-validator";

const router = Router();

router.use(authenticateUser);

// GET /api/user/profile
router.get("/profile", async (req: AuthRequest, res: any) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.phone, u.full_name, u.referral_code, u.kyc_verified, u.created_at,
            w.balance_kes, w.total_earned, w.total_withdrawn,
            ls.current_streak, ls.longest_streak,
            (SELECT COUNT(*) FROM user_badges WHERE user_id = u.id) as badge_count,
            (SELECT COUNT(*) FROM user_machines WHERE user_id = u.id AND is_active = TRUE) as machine_count
     FROM users u
     LEFT JOIN wallets w ON w.user_id = u.id
     LEFT JOIN login_streaks ls ON ls.user_id = u.id
     WHERE u.id = $1`,
    [req.user!.id]
  );

  if (rows.length === 0) return res.status(404).json({ error: "User not found" });
  res.json(rows[0]);
});

// PUT /api/user/profile
router.put(
  "/profile",
  [body("fullName").isLength({ min: 2, max: 100 })],
  async (req: AuthRequest, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { fullName } = req.body;
    await pool.query(
      `UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2`,
      [fullName, req.user!.id]
    );
    res.json({ message: "Profile updated" });
  }
);

// GET /api/user/dashboard
router.get("/dashboard", async (req: AuthRequest, res: any) => {
  const userId = req.user!.id;

  const [walletRes, machinesRes, txRes, streakRes, notifRes] = await Promise.all([
    pool.query(
      `SELECT balance_kes, total_earned, total_withdrawn FROM wallets WHERE user_id = $1`,
      [userId]
    ),
    pool.query(
      `SELECT um.id, mt.name, mt.icon, mt.weekly_amount_kes, mt.weekly_return_pct,
              um.purchased_at, um.next_payout_at, um.total_paid_out
       FROM user_machines um
       JOIN machine_tiers mt ON mt.id = um.tier_id
       WHERE um.user_id = $1 AND um.is_active = TRUE
       ORDER BY um.purchased_at DESC`,
      [userId]
    ),
    pool.query(
      `SELECT id, type, amount_kes, direction, description, created_at, status
       FROM transactions WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 10`,
      [userId]
    ),
    pool.query(
      `SELECT current_streak, longest_streak, last_login_date FROM login_streaks WHERE user_id = $1`,
      [userId]
    ),
    pool.query(
      `SELECT COUNT(*) as unread FROM notifications WHERE user_id = $1 AND read = FALSE`,
      [userId]
    ),
  ]);

  res.json({
    wallet: walletRes.rows[0] || { balance_kes: "0", total_earned: "0", total_withdrawn: "0" },
    machines: machinesRes.rows,
    recentTransactions: txRes.rows,
    streak: streakRes.rows[0] || { current_streak: 0, longest_streak: 0 },
    unreadNotifications: parseInt(notifRes.rows[0]?.unread || "0"),
  });
});

// GET /api/user/notifications
router.get("/notifications", async (req: AuthRequest, res: any) => {
  const { rows } = await pool.query(
    `SELECT id, title, body, type, read, sent_at
     FROM notifications WHERE user_id = $1
     ORDER BY sent_at DESC LIMIT 20`,
    [req.user!.id]
  );
  res.json(rows);
});

// PUT /api/user/notifications/:id/read
router.put("/notifications/:id/read", async (req: AuthRequest, res: any) => {
  await pool.query(
    `UPDATE notifications SET read = TRUE WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user!.id]
  );
  res.json({ message: "Marked as read" });
});

// PUT /api/user/notifications/read-all
router.put("/notifications/read-all", async (req: AuthRequest, res: any) => {
  await pool.query(
    `UPDATE notifications SET read = TRUE WHERE user_id = $1`,
    [req.user!.id]
  );
  res.json({ message: "All marked as read" });
});

export default router;

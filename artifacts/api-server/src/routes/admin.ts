import { Router } from "express";
import { pool } from "@workspace/db";
import { authenticateAdmin, AuthRequest } from "../middleware/auth";
import { body, validationResult } from "express-validator";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { sendNotificationToAll } from "../lib/notifications";

const router = Router();

// POST /api/admin/login
router.post(
  "/login",
  [body("username").notEmpty(), body("password").notEmpty()],
  async (req: any, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { username, password } = req.body;

    const { rows } = await pool.query(
      `SELECT id, username, password_hash, role FROM admins WHERE username = $1`,
      [username]
    );

    if (rows.length === 0) return res.status(401).json({ error: "Invalid credentials" });

    const valid = await bcrypt.compare(password, rows[0].password_hash);
    if (!valid) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign(
      { id: rows[0].id, username: rows[0].username, role: rows[0].role },
      process.env.ADMIN_JWT_SECRET!,
      { expiresIn: "8h" }
    );

    // Audit log
    await pool.query(
      `INSERT INTO audit_log (actor_id, actor_type, action, ip_address) VALUES ($1, 'admin', 'admin_login', $2)`,
      [rows[0].id, req.ip]
    );

    res.json({ token, admin: { id: rows[0].id, username: rows[0].username, role: rows[0].role } });
  }
);

router.use(authenticateAdmin);

// GET /api/admin/dashboard
router.get("/dashboard", async (req: AuthRequest, res: any) => {
  const [users, deposits, withdrawals, machines, payouts, signups] = await Promise.all([
    pool.query(`SELECT COUNT(*) as total FROM users`),
    pool.query(`SELECT COALESCE(SUM(amount_kes), 0) as total FROM deposits WHERE status = 'confirmed' AND confirmed_at >= CURRENT_DATE`),
    pool.query(`SELECT COUNT(*) as total FROM withdrawals WHERE status = 'pending'`),
    pool.query(`SELECT COUNT(*) as total FROM user_machines WHERE is_active = TRUE`),
    pool.query(`SELECT COALESCE(SUM(amount_kes), 0) as total FROM payouts WHERE status = 'processed' AND created_at >= CURRENT_DATE - 7`),
    pool.query(`SELECT COUNT(*) as total FROM users WHERE created_at >= CURRENT_DATE`),
  ]);

  res.json({
    totalUsers: parseInt(users.rows[0].total),
    depositsToday: parseFloat(deposits.rows[0].total),
    pendingWithdrawals: parseInt(withdrawals.rows[0].total),
    activeMachines: parseInt(machines.rows[0].total),
    payoutsWeek: parseFloat(payouts.rows[0].total),
    signupsToday: parseInt(signups.rows[0].total),
  });
});

// GET /api/admin/users
router.get("/users", async (req: AuthRequest, res: any) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = 20;
  const offset = (page - 1) * limit;
  const search = req.query.search as string;

  let queryStr = `
    SELECT u.id, u.phone, u.full_name, u.is_active, u.created_at, u.kyc_verified,
           w.balance_kes,
           COUNT(DISTINCT um.id) as machine_count
    FROM users u
    LEFT JOIN wallets w ON w.user_id = u.id
    LEFT JOIN user_machines um ON um.user_id = u.id AND um.is_active = TRUE
  `;
  const params: any[] = [];

  if (search) {
    queryStr += ` WHERE u.full_name ILIKE $1 OR u.phone ILIKE $1`;
    params.push(`%${search}%`);
  }

  queryStr += ` GROUP BY u.id, w.balance_kes ORDER BY u.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
  params.push(limit, offset);

  const { rows } = await pool.query(queryStr, params);
  res.json({ users: rows, page, limit });
});

// GET /api/admin/users/:id
router.get("/users/:id", async (req: AuthRequest, res: any) => {
  const { id } = req.params;

  const [user, wallet, machines, txs, refs] = await Promise.all([
    pool.query(`SELECT * FROM users WHERE id = $1`, [id]),
    pool.query(`SELECT * FROM wallets WHERE user_id = $1`, [id]),
    pool.query(`
      SELECT um.*, mt.name, mt.icon FROM user_machines um
      JOIN machine_tiers mt ON mt.id = um.tier_id
      WHERE um.user_id = $1 ORDER BY um.purchased_at DESC
    `, [id]),
    pool.query(`SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, [id]),
    pool.query(`
      SELECT r.*, u.full_name as referred_name FROM referrals r
      JOIN users u ON u.id = r.referred_id WHERE r.referrer_id = $1
    `, [id]),
  ]);

  if (user.rows.length === 0) return res.status(404).json({ error: "User not found" });

  res.json({
    user: user.rows[0],
    wallet: wallet.rows[0],
    machines: machines.rows,
    transactions: txs.rows,
    referrals: refs.rows,
  });
});

// PUT /api/admin/users/:id/suspend
router.put("/users/:id/suspend", async (req: AuthRequest, res: any) => {
  const { id } = req.params;
  const { suspend } = req.body;

  await pool.query(`UPDATE users SET is_active = $1 WHERE id = $2`, [!suspend, id]);

  await pool.query(
    `INSERT INTO audit_log (actor_id, actor_type, action, target_table, target_id, ip_address)
     VALUES ($1, 'admin', $2, 'users', $3, $4)`,
    [req.admin!.id, suspend ? "suspend_user" : "unsuspend_user", id, req.ip]
  );

  res.json({ message: suspend ? "User suspended" : "User unsuspended" });
});

// GET /api/admin/withdrawals
router.get("/withdrawals", async (req: AuthRequest, res: any) => {
  const { rows } = await pool.query(
    `SELECT w.*, u.full_name, u.phone FROM withdrawals w
     JOIN users u ON u.id = w.user_id
     WHERE w.status = 'pending'
     ORDER BY w.created_at ASC`
  );
  res.json(rows);
});

// PUT /api/admin/withdrawals/:id/approve
router.put("/withdrawals/:id/approve", async (req: AuthRequest, res: any) => {
  const { id } = req.params;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const withdrawal = await client.query(
      `SELECT * FROM withdrawals WHERE id = $1 AND status = 'pending' FOR UPDATE`,
      [id]
    );

    if (withdrawal.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Withdrawal not found" });
    }

    const w = withdrawal.rows[0];

    await client.query(
      `UPDATE withdrawals SET status = 'approved', approved_by = $1, processed_at = NOW() WHERE id = $2`,
      [req.admin!.id, id]
    );

    await client.query(
      `UPDATE wallets SET locked_balance = locked_balance - $1, total_withdrawn = total_withdrawn + $1, updated_at = NOW() WHERE user_id = $2`,
      [w.amount_kes, w.user_id]
    );

    await client.query(
      `INSERT INTO transactions (user_id, type, amount_kes, direction, balance_before, balance_after, description, idempotency_key)
       SELECT user_id, 'withdrawal', amount_kes, 'debit', balance_kes, balance_kes, 'Withdrawal Approved', $1
       FROM wallets WHERE user_id = $2`,
      [`withdraw-${id}`, w.user_id]
    );

    await pool.query(
      `INSERT INTO audit_log (actor_id, actor_type, action, target_table, target_id, ip_address)
       VALUES ($1, 'admin', 'approve_withdrawal', 'withdrawals', $2, $3)`,
      [req.admin!.id, id, req.ip]
    );

    await client.query("COMMIT");

    const { sendNotificationToUser } = await import("../lib/notifications");
    await sendNotificationToUser(
      w.user_id,
      "Withdrawal Approved!",
      `Your KES ${parseFloat(w.net_amount).toFixed(0)} withdrawal has been sent to your M-Pesa`,
      "withdrawal"
    );

    res.json({ message: "Withdrawal approved" });
  } catch (err) {
    await client.query("ROLLBACK");
    req.log.error({ err }, "approve withdrawal error");
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
});

// PUT /api/admin/withdrawals/:id/reject
router.put("/withdrawals/:id/reject", async (req: AuthRequest, res: any) => {
  const { id } = req.params;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const withdrawal = await client.query(
      `SELECT * FROM withdrawals WHERE id = $1 AND status = 'pending' FOR UPDATE`,
      [id]
    );

    if (withdrawal.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Withdrawal not found" });
    }

    const w = withdrawal.rows[0];

    await client.query(
      `UPDATE withdrawals SET status = 'rejected', processed_at = NOW() WHERE id = $1`,
      [id]
    );

    // Return funds to wallet
    await client.query(
      `UPDATE wallets SET balance_kes = balance_kes + $1, locked_balance = locked_balance - $1, updated_at = NOW() WHERE user_id = $2`,
      [w.amount_kes, w.user_id]
    );

    await client.query("COMMIT");

    const { sendNotificationToUser } = await import("../lib/notifications");
    await sendNotificationToUser(
      w.user_id,
      "Withdrawal Rejected",
      `Your withdrawal of KES ${parseFloat(w.amount_kes).toFixed(0)} was declined. Funds returned to wallet.`,
      "withdrawal"
    );

    res.json({ message: "Withdrawal rejected, funds returned" });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
});

// GET /api/admin/payouts
router.get("/payouts", async (req: AuthRequest, res: any) => {
  const { rows } = await pool.query(
    `SELECT p.*, u.full_name, mt.name as machine_name
     FROM payouts p
     JOIN users u ON u.id = p.user_id
     JOIN user_machines um ON um.id = p.machine_id
     JOIN machine_tiers mt ON mt.id = um.tier_id
     WHERE p.payout_week >= CURRENT_DATE - 7
     ORDER BY p.created_at DESC`
  );
  res.json(rows);
});

// POST /api/admin/payouts/run-now
router.post("/payouts/run-now", async (req: AuthRequest, res: any) => {
  const { runPayouts } = await import("../jobs/payouts");
  try {
    const result = await runPayouts();
    await pool.query(
      `INSERT INTO audit_log (actor_id, actor_type, action, new_value, ip_address)
       VALUES ($1, 'admin', 'manual_payout_run', $2, $3)`,
      [req.admin!.id, JSON.stringify(result), req.ip]
    );
    res.json({ message: "Payouts processed", result });
  } catch (err) {
    res.status(500).json({ error: "Payout run failed" });
  }
});

// GET /api/admin/spin-prizes
router.get("/spin-prizes", async (req: AuthRequest, res: any) => {
  const { rows } = await pool.query(`SELECT * FROM spin_prizes ORDER BY id`);
  res.json(rows);
});

// PUT /api/admin/spin-prizes/:id
router.put("/spin-prizes/:id", async (req: AuthRequest, res: any) => {
  const { id } = req.params;
  const { cashAmount, probabilityWeight, isActive } = req.body;

  await pool.query(
    `UPDATE spin_prizes SET cash_amount = COALESCE($1, cash_amount), probability_weight = COALESCE($2, probability_weight), is_active = COALESCE($3, is_active) WHERE id = $4`,
    [cashAmount, probabilityWeight, isActive, id]
  );

  res.json({ message: "Prize updated" });
});

// GET /api/admin/audit-log
router.get("/audit-log", async (req: AuthRequest, res: any) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = 50;
  const offset = (page - 1) * limit;

  const { rows } = await pool.query(
    `SELECT * FROM audit_log ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  res.json({ logs: rows, page, limit });
});

// POST /api/admin/notifications/broadcast
router.post("/notifications/broadcast", async (req: AuthRequest, res: any) => {
  const { title, body, audience } = req.body;

  if (!title || !body) return res.status(400).json({ error: "Title and body required" });

  await sendNotificationToAll(title, body, "broadcast");

  await pool.query(
    `INSERT INTO audit_log (actor_id, actor_type, action, new_value, ip_address)
     VALUES ($1, 'admin', 'broadcast_notification', $2, $3)`,
    [req.admin!.id, JSON.stringify({ title, body, audience }), req.ip]
  );

  res.json({ message: "Notification broadcast sent" });
});

export default router;

import { Router } from "express";
import { pool } from "@workspace/db";
import { authenticateUser, AuthRequest } from "../middleware/auth";
import { body, query, validationResult } from "express-validator";
import { sendNotificationToUser, awardBadge } from "../lib/notifications";

const router = Router();
router.use(authenticateUser);

// GET /api/wallet/balance
router.get("/balance", async (req: AuthRequest, res: any) => {
  const { rows } = await pool.query(
    `SELECT balance_kes, balance_usdt, locked_balance, total_earned, total_withdrawn
     FROM wallets WHERE user_id = $1`,
    [req.user!.id]
  );
  res.json(rows[0] || {});
});

// GET /api/wallet/transactions
router.get(
  "/transactions",
  [
    query("page").optional().isInt({ min: 1 }),
    query("type").optional().isString(),
  ],
  async (req: AuthRequest, res: any) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = 20;
    const offset = (page - 1) * limit;
    const type = req.query.type as string;

    let queryStr = `SELECT * FROM transactions WHERE user_id = $1`;
    const params: any[] = [req.user!.id];

    if (type && type !== "all") {
      queryStr += ` AND type = $2`;
      params.push(type);
      queryStr += ` ORDER BY created_at DESC LIMIT $3 OFFSET $4`;
      params.push(limit, offset);
    } else {
      queryStr += ` ORDER BY created_at DESC LIMIT $2 OFFSET $3`;
      params.push(limit, offset);
    }

    const { rows } = await pool.query(queryStr, params);
    res.json({ transactions: rows, page, limit });
  }
);

// POST /api/wallet/deposit/mpesa
router.post(
  "/deposit/mpesa",
  [
    body("phone").matches(/^\+254[0-9]{9}$/).withMessage("Invalid phone"),
    body("amount").isFloat({ min: 10 }).withMessage("Minimum deposit is KES 10"),
  ],
  async (req: AuthRequest, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { phone, amount } = req.body;
    const userId = req.user!.id;

    // Create pending deposit record
    const depositRes = await pool.query(
      `INSERT INTO deposits (user_id, method, amount_kes, status)
       VALUES ($1, 'mpesa', $2, 'pending') RETURNING id`,
      [userId, amount]
    );

    const depositId = depositRes.rows[0].id;

    // In production, initiate Daraja STK Push here
    // For sandbox/dev, simulate
    req.log.info({ phone, amount, depositId }, "M-Pesa STK Push initiated (sandbox)");

    res.json({
      message: "STK Push sent to your phone",
      depositId,
      checkoutRequestId: `sandbox-${depositId}`,
      sandbox: process.env.NODE_ENV === "development",
    });
  }
);

// POST /api/wallet/deposit/mpesa/callback
router.post("/deposit/mpesa/callback", async (req: any, res: any) => {
  const { Body } = req.body;

  if (!Body?.stkCallback) {
    return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  }

  const { CheckoutRequestID, ResultCode, CallbackMetadata } = Body.stkCallback;

  if (ResultCode !== 0) {
    await pool.query(
      `UPDATE deposits SET status = 'failed' WHERE external_ref = $1`,
      [CheckoutRequestID]
    );
    return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  }

  const metadata: any = {};
  CallbackMetadata?.Item?.forEach((item: any) => {
    metadata[item.Name] = item.Value;
  });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const deposit = await client.query(
      `UPDATE deposits SET status = 'confirmed', external_ref = $1, confirmed_at = NOW()
       WHERE external_ref = $1 OR (status = 'pending' AND user_id IS NOT NULL)
       RETURNING user_id, amount_kes`,
      [CheckoutRequestID]
    );

    if (deposit.rows.length > 0) {
      const { user_id, amount_kes } = deposit.rows[0];
      const amount = parseFloat(amount_kes);

      const wallet = await client.query(
        `SELECT balance_kes FROM wallets WHERE user_id = $1 FOR UPDATE`,
        [user_id]
      );
      const balance = parseFloat(wallet.rows[0]?.balance_kes || "0");

      await client.query(
        `UPDATE wallets SET balance_kes = balance_kes + $1, updated_at = NOW() WHERE user_id = $2`,
        [amount, user_id]
      );

      await client.query(
        `INSERT INTO transactions (user_id, type, amount_kes, direction, balance_before, balance_after, description, idempotency_key)
         VALUES ($1, 'deposit', $2, 'credit', $3, $4, 'M-Pesa Deposit', $5)`,
        [user_id, amount, balance, balance + amount, `mpesa-${CheckoutRequestID}`]
      );

      await sendNotificationToUser(
        user_id,
        "Deposit Confirmed!",
        `KES ${amount.toFixed(0)} has been added to your wallet`,
        "deposit"
      );

      // Check whale badge
      const totalDeposits = await client.query(
        `SELECT COALESCE(SUM(amount_kes), 0) as total FROM deposits WHERE user_id = $1 AND status = 'confirmed'`,
        [user_id]
      );
      if (parseFloat(totalDeposits.rows[0].total) >= 50000) {
        await awardBadge(user_id, "whale", "Whale 🐋");
      }
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    req.log.error({ err }, "mpesa callback error");
  } finally {
    client.release();
  }

  res.json({ ResultCode: 0, ResultDesc: "Accepted" });
});

// POST /api/wallet/withdraw
router.post(
  "/withdraw",
  [
    body("method").isIn(["mpesa", "usdt"]),
    body("amount").isFloat({ min: 200 }).withMessage("Minimum withdrawal is KES 200"),
    body("destination").notEmpty(),
  ],
  async (req: AuthRequest, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { method, amount, destination } = req.body;
    const userId = req.user!.id;
    const fee = Math.max(amount * 0.02, 10);
    const netAmount = amount - fee;
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const wallet = await client.query(
        `SELECT balance_kes FROM wallets WHERE user_id = $1 FOR UPDATE`,
        [userId]
      );
      const balance = parseFloat(wallet.rows[0]?.balance_kes || "0");

      if (balance < amount) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Insufficient balance" });
      }

      await client.query(
        `UPDATE wallets SET balance_kes = balance_kes - $1, locked_balance = locked_balance + $1, updated_at = NOW() WHERE user_id = $2`,
        [amount, userId]
      );

      await client.query(
        `INSERT INTO withdrawals (user_id, method, amount_kes, fee_kes, net_amount, destination)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, method, amount, fee, netAmount, destination]
      );

      await client.query("COMMIT");

      res.json({
        message: "Withdrawal request submitted. Processing within 24 hours.",
        fee,
        netAmount,
      });
    } catch (err) {
      await client.query("ROLLBACK");
      req.log.error({ err }, "withdraw error");
      res.status(500).json({ error: "Server error" });
    } finally {
      client.release();
    }
  }
);

export default router;

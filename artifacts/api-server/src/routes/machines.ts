import { Router } from "express";
import { pool } from "@workspace/db";
import { authenticateUser, AuthRequest } from "../middleware/auth";
import { body, validationResult } from "express-validator";
import { sendNotificationToUser, awardBadge } from "../lib/notifications";

const router = Router();
router.use(authenticateUser);

// GET /api/machines/tiers
router.get("/tiers", async (req: any, res: any) => {
  const { rows } = await pool.query(
    `SELECT * FROM machine_tiers WHERE is_active = TRUE ORDER BY sort_order`
  );
  res.json(rows);
});

// GET /api/machines/mine
router.get("/mine", async (req: AuthRequest, res: any) => {
  const { rows } = await pool.query(
    `SELECT um.id, mt.name, mt.icon, mt.weekly_amount_kes, mt.price_kes, mt.weekly_return_pct,
            um.purchased_at, um.next_payout_at, um.last_payout_at, um.total_paid_out, um.is_active
     FROM user_machines um
     JOIN machine_tiers mt ON mt.id = um.tier_id
     WHERE um.user_id = $1 AND um.is_active = TRUE
     ORDER BY um.purchased_at DESC`,
    [req.user!.id]
  );
  res.json(rows);
});

// POST /api/machines/buy
router.post(
  "/buy",
  [body("tierId").isInt({ min: 1 })],
  async (req: AuthRequest, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { tierId } = req.body;
    const userId = req.user!.id;
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const tier = await client.query(
        `SELECT * FROM machine_tiers WHERE id = $1 AND is_active = TRUE`,
        [tierId]
      );
      if (tier.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Machine tier not found" });
      }

      const price = parseFloat(tier.rows[0].price_kes);

      const wallet = await client.query(
        `SELECT balance_kes FROM wallets WHERE user_id = $1 FOR UPDATE`,
        [userId]
      );

      const balance = parseFloat(wallet.rows[0]?.balance_kes || "0");
      if (balance < price) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Insufficient balance", required: price, available: balance });
      }

      const newBalance = balance - price;

      await client.query(
        `UPDATE wallets SET balance_kes = $1, updated_at = NOW() WHERE user_id = $2`,
        [newBalance, userId]
      );

      const machineRes = await client.query(
        `INSERT INTO user_machines (user_id, tier_id) VALUES ($1, $2) RETURNING id`,
        [userId, tierId]
      );
      const machineId = machineRes.rows[0].id;

      await client.query(
        `INSERT INTO transactions (user_id, type, amount_kes, direction, balance_before, balance_after, description, idempotency_key)
         VALUES ($1, 'purchase', $2, 'debit', $3, $4, $5, $6)`,
        [userId, price, balance, newBalance, `Bought ${tier.rows[0].name}`, `buy-${userId}-${Date.now()}`]
      );

      // Award spin ticket
      await client.query(
        `INSERT INTO spin_tickets (user_id, source) VALUES ($1, 'machine_purchase')`,
        [userId]
      );

      // Check referral
      const user = await client.query(
        `SELECT referred_by, full_name FROM users WHERE id = $1`,
        [userId]
      );

      if (user.rows[0]?.referred_by) {
        const referrerId = user.rows[0].referred_by;
        const commission = price * 0.08;

        const referrerWallet = await client.query(
          `SELECT balance_kes FROM wallets WHERE user_id = $1 FOR UPDATE`,
          [referrerId]
        );
        const refBalance = parseFloat(referrerWallet.rows[0]?.balance_kes || "0");
        const newRefBalance = refBalance + commission;

        await client.query(
          `UPDATE wallets SET balance_kes = $1, total_earned = total_earned + $2, updated_at = NOW() WHERE user_id = $3`,
          [newRefBalance, commission, referrerId]
        );

        await client.query(
          `INSERT INTO transactions (user_id, type, amount_kes, direction, balance_before, balance_after, description, idempotency_key)
           VALUES ($1, 'referral_commission', $2, 'credit', $3, $4, $5, $6)`,
          [referrerId, commission, refBalance, newRefBalance, `Commission from ${user.rows[0].full_name}'s purchase`, `ref-${referrerId}-${machineId}`]
        );

        await client.query(
          `UPDATE referrals SET machine_id = $1, purchase_amount = $2, commission_amt = $3, status = 'paid', paid_at = NOW()
           WHERE referrer_id = $4 AND referred_id = $5 AND status = 'pending'`,
          [machineId, price, commission, referrerId, userId]
        );

        await sendNotificationToUser(
          referrerId,
          "Referral Commission!",
          `${user.rows[0].full_name} bought a ${tier.rows[0].name}! You earned KES ${commission.toFixed(2)}`,
          "commission"
        );
      }

      await client.query("COMMIT");

      // Award badges
      const machineCount = await pool.query(
        `SELECT COUNT(*) as cnt FROM user_machines WHERE user_id = $1 AND is_active = TRUE`,
        [userId]
      );
      if (parseInt(machineCount.rows[0].cnt) === 1) {
        await awardBadge(userId, "first_machine", "First Machine 🏁");
      }
      if (tierId === 4) {
        await awardBadge(userId, "diamond_miner", "Diamond Miner 💎");
      }

      await sendNotificationToUser(
        userId,
        "Machine Purchased!",
        `Your ${tier.rows[0].name} is now mining! You got 1 free spin ticket.`,
        "purchase"
      );

      res.json({
        message: "Machine purchased successfully",
        machineId,
        newBalance,
        spinTicketAwarded: true,
      });
    } catch (err) {
      await client.query("ROLLBACK");
      req.log.error({ err }, "buy machine error");
      res.status(500).json({ error: "Server error" });
    } finally {
      client.release();
    }
  }
);

// GET /api/machines/fractions
router.get("/fractions", async (req: any, res: any) => {
  const { rows } = await pool.query(
    `SELECT mf.id, mf.pct_for_sale, mf.asking_price, mf.listed_at,
            mt.name as machine_name, mt.icon,
            u.full_name as seller_name
     FROM machine_fractions mf
     JOIN user_machines um ON um.id = mf.machine_id
     JOIN machine_tiers mt ON mt.id = um.tier_id
     JOIN users u ON u.id = mf.seller_id
     WHERE mf.status = 'listed'
     ORDER BY mf.listed_at DESC`
  );
  res.json(rows);
});

// POST /api/machines/sell-fraction
router.post(
  "/sell-fraction",
  [
    body("machineId").isUUID(),
    body("pctForSale").isFloat({ min: 10, max: 90 }),
    body("askingPrice").isFloat({ min: 1 }),
  ],
  async (req: AuthRequest, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { machineId, pctForSale, askingPrice } = req.body;
    const userId = req.user!.id;

    const machine = await pool.query(
      `SELECT id FROM user_machines WHERE id = $1 AND user_id = $2 AND is_active = TRUE`,
      [machineId, userId]
    );
    if (machine.rows.length === 0) {
      return res.status(404).json({ error: "Machine not found" });
    }

    await pool.query(
      `INSERT INTO machine_fractions (machine_id, seller_id, pct_for_sale, asking_price)
       VALUES ($1, $2, $3, $4)`,
      [machineId, userId, pctForSale, askingPrice]
    );

    res.json({ message: "Fraction listed for sale" });
  }
);

// POST /api/machines/buy-fraction
router.post(
  "/buy-fraction",
  [body("fractionId").isUUID()],
  async (req: AuthRequest, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { fractionId } = req.body;
    const buyerId = req.user!.id;
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const fraction = await client.query(
        `SELECT mf.*, um.user_id as machine_owner
         FROM machine_fractions mf
         JOIN user_machines um ON um.id = mf.machine_id
         WHERE mf.id = $1 AND mf.status = 'listed' FOR UPDATE`,
        [fractionId]
      );

      if (fraction.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Fraction not found or already sold" });
      }

      const f = fraction.rows[0];
      const price = parseFloat(f.asking_price);

      if (f.seller_id === buyerId) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Cannot buy your own fraction" });
      }

      const buyerWallet = await client.query(
        `SELECT balance_kes FROM wallets WHERE user_id = $1 FOR UPDATE`,
        [buyerId]
      );
      const buyerBalance = parseFloat(buyerWallet.rows[0]?.balance_kes || "0");

      if (buyerBalance < price) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Insufficient balance" });
      }

      // Deduct from buyer
      await client.query(
        `UPDATE wallets SET balance_kes = balance_kes - $1, updated_at = NOW() WHERE user_id = $2`,
        [price, buyerId]
      );

      // Credit seller
      await client.query(
        `UPDATE wallets SET balance_kes = balance_kes + $1, updated_at = NOW() WHERE user_id = $2`,
        [price, f.seller_id]
      );

      // Mark fraction sold
      await client.query(
        `UPDATE machine_fractions SET status = 'sold', buyer_id = $1, sold_at = NOW() WHERE id = $2`,
        [buyerId, fractionId]
      );

      await client.query("COMMIT");
      res.json({ message: "Fraction purchased successfully" });
    } catch (err) {
      await client.query("ROLLBACK");
      req.log.error({ err }, "buy-fraction error");
      res.status(500).json({ error: "Server error" });
    } finally {
      client.release();
    }
  }
);

export default router;

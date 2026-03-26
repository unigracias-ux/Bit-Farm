import { Router } from "express";
import { pool } from "@workspace/db";
import { authenticateUser, AuthRequest } from "../middleware/auth";
import { awardBadge, sendNotificationToUser } from "../lib/notifications";

const router = Router();
router.use(authenticateUser);

// GET /api/spin/tickets
router.get("/tickets", async (req: AuthRequest, res: any) => {
  const { rows } = await pool.query(
    `SELECT COUNT(*) as count FROM spin_tickets WHERE user_id = $1 AND used = FALSE`,
    [req.user!.id]
  );
  res.json({ tickets: parseInt(rows[0].count) });
});

// POST /api/spin/spin
router.post("/spin", async (req: AuthRequest, res: any) => {
  const userId = req.user!.id;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Get unused ticket
    const ticket = await client.query(
      `SELECT id FROM spin_tickets WHERE user_id = $1 AND used = FALSE ORDER BY created_at ASC LIMIT 1 FOR UPDATE`,
      [userId]
    );

    if (ticket.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "No spin tickets available" });
    }

    const ticketId = ticket.rows[0].id;

    // Mark ticket as used
    await client.query(
      `UPDATE spin_tickets SET used = TRUE, used_at = NOW() WHERE id = $1`,
      [ticketId]
    );

    // Get active prizes
    const prizes = await client.query(
      `SELECT id, label, prize_type, cash_amount, ticket_count, probability_weight
       FROM spin_prizes WHERE is_active = TRUE`
    );

    // Weighted random selection
    const totalWeight = prizes.rows.reduce(
      (sum: number, p: any) => sum + parseInt(p.probability_weight),
      0
    );
    let random = Math.random() * totalWeight;
    let selectedPrize = prizes.rows[0];

    for (const prize of prizes.rows) {
      random -= parseInt(prize.probability_weight);
      if (random <= 0) {
        selectedPrize = prize;
        break;
      }
    }

    // Record result
    await client.query(
      `INSERT INTO spin_results (user_id, ticket_id, prize_id) VALUES ($1, $2, $3)`,
      [userId, ticketId, selectedPrize.id]
    );

    // Process prize
    if (selectedPrize.prize_type === "cash" && selectedPrize.cash_amount) {
      const amount = parseFloat(selectedPrize.cash_amount);
      const wallet = await client.query(
        `SELECT balance_kes FROM wallets WHERE user_id = $1 FOR UPDATE`,
        [userId]
      );
      const balance = parseFloat(wallet.rows[0]?.balance_kes || "0");

      await client.query(
        `UPDATE wallets SET balance_kes = balance_kes + $1, total_earned = total_earned + $1, updated_at = NOW() WHERE user_id = $2`,
        [amount, userId]
      );

      await client.query(
        `INSERT INTO transactions (user_id, type, amount_kes, direction, balance_before, balance_after, description, idempotency_key)
         VALUES ($1, 'spin_prize', $2, 'credit', $3, $4, $5, $6)`,
        [userId, amount, balance, balance + amount, `Spin Prize: ${selectedPrize.label}`, `spin-${ticketId}`]
      );

      await sendNotificationToUser(
        userId,
        "Spin Win!",
        `You won ${selectedPrize.label} on the spin wheel!`,
        "spin"
      );
    } else if (selectedPrize.prize_type === "tickets" && selectedPrize.ticket_count) {
      for (let i = 0; i < parseInt(selectedPrize.ticket_count); i++) {
        await client.query(
          `INSERT INTO spin_tickets (user_id, source) VALUES ($1, 'spin_prize')`,
          [userId]
        );
      }
    }

    await client.query("COMMIT");

    // Award lucky spinner badge on first win
    if (selectedPrize.prize_type !== "empty") {
      await awardBadge(userId, "lucky_spinner", "Lucky Spinner 🎰");
    }

    res.json({
      prize: selectedPrize,
      won: selectedPrize.prize_type !== "empty",
    });
  } catch (err) {
    await client.query("ROLLBACK");
    req.log.error({ err }, "spin error");
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
});

// GET /api/spin/history
router.get("/history", async (req: AuthRequest, res: any) => {
  const { rows } = await pool.query(
    `SELECT sr.created_at, sp.label, sp.prize_type, sp.cash_amount
     FROM spin_results sr
     JOIN spin_prizes sp ON sp.id = sr.prize_id
     WHERE sr.user_id = $1
     ORDER BY sr.created_at DESC LIMIT 10`,
    [req.user!.id]
  );
  res.json(rows);
});

export default router;

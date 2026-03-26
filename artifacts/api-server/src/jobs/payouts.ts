import { pool } from "@workspace/db";
import { logger } from "../lib/logger";
import { sendNotificationToUser, awardBadge } from "../lib/notifications";

export async function runPayouts() {
  const startTime = Date.now();
  let machinesProcessed = 0;
  let totalAmountPaid = 0;
  const errors: string[] = [];

  logger.info("Starting weekly payout job");

  const dueMachines = await pool.query(
    `SELECT um.id as machine_id, um.user_id, mt.weekly_amount_kes, mt.name as machine_name
     FROM user_machines um
     JOIN machine_tiers mt ON mt.id = um.tier_id
     WHERE um.is_active = TRUE AND um.next_payout_at <= NOW()`
  );

  logger.info({ count: dueMachines.rows.length }, "Machines due for payout");

  for (const machine of dueMachines.rows) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const amount = parseFloat(machine.weekly_amount_kes);
      const today = new Date().toISOString().split("T")[0];

      const wallet = await client.query(
        `SELECT balance_kes, total_earned FROM wallets WHERE user_id = $1 FOR UPDATE`,
        [machine.user_id]
      );

      const balance = parseFloat(wallet.rows[0]?.balance_kes || "0");
      const totalEarned = parseFloat(wallet.rows[0]?.total_earned || "0");

      await client.query(
        `UPDATE wallets SET
           balance_kes = balance_kes + $1,
           total_earned = total_earned + $1,
           updated_at = NOW()
         WHERE user_id = $2`,
        [amount, machine.user_id]
      );

      await client.query(
        `INSERT INTO payouts (user_id, machine_id, amount_kes, payout_week, status, processed_at)
         VALUES ($1, $2, $3, $4, 'processed', NOW())`,
        [machine.user_id, machine.machine_id, amount, today]
      );

      await client.query(
        `INSERT INTO transactions (user_id, type, amount_kes, direction, balance_before, balance_after, description, idempotency_key)
         VALUES ($1, 'payout', $2, 'credit', $3, $4, $5, $6)`,
        [
          machine.user_id,
          amount,
          balance,
          balance + amount,
          `Weekly payout from ${machine.machine_name}`,
          `payout-${machine.machine_id}-${today}`,
        ]
      );

      await client.query(
        `UPDATE user_machines SET
           last_payout_at = NOW(),
           next_payout_at = NOW() + INTERVAL '7 days',
           total_paid_out = total_paid_out + $1
         WHERE id = $2`,
        [amount, machine.machine_id]
      );

      await client.query("COMMIT");

      machinesProcessed++;
      totalAmountPaid += amount;

      await sendNotificationToUser(
        machine.user_id,
        "Payday!",
        `${machine.machine_name} just earned you KES ${amount.toFixed(0)}. Check your wallet!`,
        "payout"
      );

      // Check badges
      const newTotalEarned = totalEarned + amount;
      if (newTotalEarned >= 10000) {
        await awardBadge(machine.user_id, "kes_10k", "KES 10,000 Earned 🌟");
      }
      if (newTotalEarned >= 50000) {
        await awardBadge(machine.user_id, "top_earner", "Top Earner 🏆");
      }

      // First payout badge
      const payoutCount = await pool.query(
        `SELECT COUNT(*) as cnt FROM payouts WHERE user_id = $1 AND status = 'processed'`,
        [machine.user_id]
      );
      if (parseInt(payoutCount.rows[0].cnt) === 1) {
        await awardBadge(machine.user_id, "first_payout", "First Payout 💰");
      }
    } catch (err: any) {
      await client.query("ROLLBACK");
      errors.push(`Machine ${machine.machine_id}: ${err.message}`);
      logger.error({ err, machine }, "Payout failed for machine");
    } finally {
      client.release();
    }
  }

  const duration = Date.now() - startTime;
  const result = { machinesProcessed, totalAmountPaid, duration, errors };

  await pool.query(
    `INSERT INTO audit_log (actor_type, action, new_value)
     VALUES ('system', 'payout_run', $1)`,
    [JSON.stringify(result)]
  );

  logger.info(result, "Payout job completed");
  return result;
}

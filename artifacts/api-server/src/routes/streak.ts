import { Router } from "express";
import { pool } from "@workspace/db";
import { authenticateUser, AuthRequest } from "../middleware/auth";
import { awardBadge, sendNotificationToUser } from "../lib/notifications";

const router = Router();
router.use(authenticateUser);

// POST /api/streak/checkin
router.post("/checkin", async (req: AuthRequest, res: any) => {
  const userId = req.user!.id;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const streak = await client.query(
      `SELECT current_streak, longest_streak, last_login_date FROM login_streaks WHERE user_id = $1 FOR UPDATE`,
      [userId]
    );

    const today = new Date().toISOString().split("T")[0];
    let currentStreak = streak.rows[0]?.current_streak || 0;
    let longestStreak = streak.rows[0]?.longest_streak || 0;
    const lastDate = streak.rows[0]?.last_login_date;

    let bonusTickets = 0;
    let alreadyCheckedIn = false;

    if (lastDate === today) {
      alreadyCheckedIn = true;
    } else {
      const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

      if (!lastDate || lastDate < yesterday) {
        currentStreak = 1;
      } else if (lastDate === yesterday) {
        currentStreak += 1;
      }

      longestStreak = Math.max(longestStreak, currentStreak);

      // Milestone rewards
      if (currentStreak === 3) {
        bonusTickets = 1;
      } else if (currentStreak === 7) {
        bonusTickets = 1;
      } else if (currentStreak === 30) {
        bonusTickets = 2;
        await awardBadge(userId, "loyal_miner", "Loyal Miner 🔥");
      }

      if (bonusTickets > 0) {
        for (let i = 0; i < bonusTickets; i++) {
          await client.query(
            `INSERT INTO spin_tickets (user_id, source) VALUES ($1, 'streak_bonus')`,
            [userId]
          );
        }
        await sendNotificationToUser(
          userId,
          "Streak Bonus!",
          `${currentStreak} day streak! You earned ${bonusTickets} bonus spin ticket(s)`,
          "streak"
        );
      }

      await client.query(
        `INSERT INTO login_streaks (user_id, current_streak, longest_streak, last_login_date)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id) DO UPDATE SET
           current_streak = $2, longest_streak = $3, last_login_date = $4, updated_at = NOW()`,
        [userId, currentStreak, longestStreak, today]
      );
    }

    await client.query("COMMIT");

    res.json({
      currentStreak,
      longestStreak,
      alreadyCheckedIn,
      bonusTickets,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    req.log.error({ err }, "checkin error");
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
});

export default router;

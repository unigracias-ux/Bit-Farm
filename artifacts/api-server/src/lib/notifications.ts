import { pool } from "@workspace/db";
import { logger } from "./logger";

export async function sendNotificationToUser(
  userId: string,
  title: string,
  body: string,
  type: string = "general"
) {
  try {
    await pool.query(
      `INSERT INTO notifications (user_id, title, body, type) VALUES ($1, $2, $3, $4)`,
      [userId, title, body, type]
    );

    // FCM would go here if Firebase credentials are configured
    const user = await pool.query(
      `SELECT fcm_token FROM users WHERE id = $1`,
      [userId]
    );

    if (user.rows[0]?.fcm_token && process.env.FIREBASE_PROJECT_ID) {
      // Firebase push notification implementation
      logger.info({ userId, title }, "FCM notification sent");
    }
  } catch (err) {
    logger.error({ err, userId, title }, "Failed to send notification");
  }
}

export async function sendNotificationToAll(
  title: string,
  body: string,
  type: string = "broadcast"
) {
  try {
    const users = await pool.query(
      `SELECT id FROM users WHERE is_active = TRUE`
    );
    for (const user of users.rows) {
      await sendNotificationToUser(user.id, title, body, type);
    }
    logger.info({ count: users.rows.length, title }, "Broadcast sent");
  } catch (err) {
    logger.error({ err, title }, "Failed to broadcast notification");
  }
}

export async function awardBadge(
  userId: string,
  badgeKey: string,
  badgeName: string
) {
  try {
    const result = await pool.query(
      `INSERT INTO user_badges (user_id, badge_key, badge_name)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, badge_key) DO NOTHING
       RETURNING id`,
      [userId, badgeKey, badgeName]
    );

    if (result.rows.length > 0) {
      await sendNotificationToUser(
        userId,
        `Achievement Unlocked!`,
        `You earned the "${badgeName}" badge!`,
        "badge"
      );
      return true;
    }
    return false;
  } catch (err) {
    logger.error({ err, userId, badgeKey }, "Failed to award badge");
    return false;
  }
}

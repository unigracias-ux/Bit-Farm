import { Router } from "express";
import { body, validationResult } from "express-validator";
import { pool } from "@workspace/db";
import { generateAccessToken, generateRefreshToken, rotateRefreshToken } from "../lib/tokens";
import { authenticateUser, AuthRequest } from "../middleware/auth";
import crypto from "crypto";

const router = Router();

const OTP_EXPIRY_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function generateReferralCode() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

// POST /api/auth/send-otp
router.post(
  "/send-otp",
  [body("phone").matches(/^\+254[0-9]{9}$/).withMessage("Invalid Kenyan phone number")],
  async (req: any, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { phone } = req.body;

    const user = await pool.query(
      `SELECT locked_until FROM users WHERE phone = $1`,
      [phone]
    );

    if (user.rows[0]?.locked_until && new Date(user.rows[0].locked_until) > new Date()) {
      return res.status(429).json({ error: "Account temporarily locked. Try again later." });
    }

    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    await pool.query(
      `INSERT INTO otp_codes (phone, code, expires_at) VALUES ($1, $2, $3)`,
      [phone, otp, expiresAt]
    );

    // In sandbox mode, log the OTP
    req.log.info({ phone, otp }, "OTP generated (sandbox)");

    // Africa's Talking SMS would go here with real credentials
    // For now return OTP in dev mode
    const response: any = { message: "OTP sent", expiresAt };
    if (process.env.NODE_ENV === "development") {
      response.otp = otp; // Only expose in dev
    }

    res.json(response);
  }
);

// POST /api/auth/verify-otp
router.post(
  "/verify-otp",
  [
    body("phone").notEmpty(),
    body("code").isLength({ min: 6, max: 6 }),
    body("fullName").optional().isLength({ min: 2, max: 100 }),
    body("referralCode").optional().isAlphanumeric(),
  ],
  async (req: any, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { phone, code, fullName, referralCode } = req.body;
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const user = await client.query(
        `SELECT id, login_attempts, locked_until FROM users WHERE phone = $1`,
        [phone]
      );

      if (user.rows[0]?.locked_until && new Date(user.rows[0].locked_until) > new Date()) {
        await client.query("ROLLBACK");
        return res.status(429).json({ error: "Account locked. Try again in 15 minutes." });
      }

      const otpRecord = await client.query(
        `SELECT id FROM otp_codes 
         WHERE phone = $1 AND code = $2 AND expires_at > NOW() AND used = FALSE
         ORDER BY created_at DESC LIMIT 1`,
        [phone, code]
      );

      if (otpRecord.rows.length === 0) {
        // Increment failed attempts if user exists
        if (user.rows[0]) {
          const attempts = (user.rows[0].login_attempts || 0) + 1;
          const lockUntil = attempts >= MAX_OTP_ATTEMPTS
            ? new Date(Date.now() + LOCK_DURATION_MS)
            : null;
          await client.query(
            `UPDATE users SET login_attempts = $1, locked_until = $2 WHERE phone = $3`,
            [attempts, lockUntil, phone]
          );
        }
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Invalid or expired OTP" });
      }

      await client.query(
        `UPDATE otp_codes SET used = TRUE WHERE id = $1`,
        [otpRecord.rows[0].id]
      );

      let userId: string;
      let isNewUser = false;

      if (user.rows.length === 0) {
        // New user
        if (!fullName) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: "Full name required for new users", newUser: true });
        }

        let referrerId: string | null = null;
        if (referralCode) {
          const referrer = await client.query(
            `SELECT id FROM users WHERE referral_code = $1`,
            [referralCode.toUpperCase()]
          );
          if (referrer.rows[0]) referrerId = referrer.rows[0].id;
        }

        const newUser = await client.query(
          `INSERT INTO users (phone, full_name, referral_code, referred_by)
           VALUES ($1, $2, $3, $4) RETURNING id`,
          [phone, fullName, generateReferralCode(), referrerId]
        );
        userId = newUser.rows[0].id;

        await client.query(
          `INSERT INTO wallets (user_id) VALUES ($1)`,
          [userId]
        );
        await client.query(
          `INSERT INTO login_streaks (user_id) VALUES ($1)`,
          [userId]
        );

        if (referrerId) {
          await client.query(
            `INSERT INTO referrals (referrer_id, referred_id) VALUES ($1, $2)`,
            [referrerId, userId]
          );
        }

        isNewUser = true;
      } else {
        userId = user.rows[0].id;
        await client.query(
          `UPDATE users SET login_attempts = 0, locked_until = NULL WHERE id = $1`,
          [userId]
        );
      }

      await client.query("COMMIT");

      const accessToken = generateAccessToken(userId, phone);
      const { token: refreshToken } = await generateRefreshToken(userId);

      res.cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      res.json({ accessToken, userId, isNewUser });
    } catch (err) {
      await client.query("ROLLBACK");
      req.log.error({ err }, "verify-otp error");
      res.status(500).json({ error: "Server error" });
    } finally {
      client.release();
    }
  }
);

// POST /api/auth/refresh
router.post("/refresh", async (req: any, res: any) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) return res.status(401).json({ error: "No refresh token" });

  try {
    const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    const result = await pool.query(
      `SELECT rt.user_id, u.phone 
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = $1 AND rt.expires_at > NOW()`,
      [hash]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    const { user_id, phone } = result.rows[0];

    // Rotate refresh token
    await pool.query(`DELETE FROM refresh_tokens WHERE token_hash = $1`, [hash]);
    const { token: newRefreshToken } = await generateRefreshToken(user_id);
    const accessToken = generateAccessToken(user_id, phone);

    res.cookie("refreshToken", newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ accessToken });
  } catch (err) {
    req.log.error({ err }, "refresh error");
    res.status(401).json({ error: "Invalid token" });
  }
});

// POST /api/auth/logout
router.post("/logout", authenticateUser, async (req: AuthRequest, res: any) => {
  const refreshToken = req.cookies?.refreshToken;
  if (refreshToken) {
    const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    await pool.query(`DELETE FROM refresh_tokens WHERE token_hash = $1`, [hash]);
  }
  res.clearCookie("refreshToken");
  res.json({ message: "Logged out" });
});

// POST /api/auth/register-fcm
router.post("/register-fcm", authenticateUser, async (req: AuthRequest, res: any) => {
  const { fcmToken } = req.body;
  if (!fcmToken) return res.status(400).json({ error: "FCM token required" });

  await pool.query(
    `UPDATE users SET fcm_token = $1 WHERE id = $2`,
    [fcmToken, req.user!.id]
  );
  res.json({ message: "FCM token registered" });
});

export default router;

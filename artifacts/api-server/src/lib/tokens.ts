import jwt from "jsonwebtoken";
import crypto from "crypto";
import { pool } from "@workspace/db";

export function generateAccessToken(userId: string, phone: string) {
  return jwt.sign({ id: userId, phone }, process.env.JWT_SECRET!, {
    expiresIn: "15m",
  });
}

export async function generateRefreshToken(userId: string) {
  const token = crypto.randomBytes(48).toString("hex");
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
    [userId, hash, expiresAt]
  );

  return { token, hash };
}

export async function rotateRefreshToken(oldToken: string, userId: string) {
  const oldHash = crypto.createHash("sha256").update(oldToken).digest("hex");

  const existing = await pool.query(
    `SELECT id FROM refresh_tokens WHERE user_id = $1 AND token_hash = $2 AND expires_at > NOW()`,
    [userId, oldHash]
  );

  if (existing.rows.length === 0) {
    throw new Error("Invalid refresh token");
  }

  await pool.query(
    `DELETE FROM refresh_tokens WHERE user_id = $1 AND token_hash = $2`,
    [userId, oldHash]
  );

  return generateRefreshToken(userId);
}

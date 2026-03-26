import { pool } from "@workspace/db";
import { logger } from "./logger";

export async function runMigrations() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        phone VARCHAR(20) UNIQUE NOT NULL,
        full_name VARCHAR(100) NOT NULL,
        referral_code VARCHAR(12) UNIQUE NOT NULL,
        referred_by UUID REFERENCES users(id),
        fcm_token TEXT,
        kyc_verified BOOLEAN DEFAULT FALSE,
        is_active BOOLEAN DEFAULT TRUE,
        login_attempts INT DEFAULT 0,
        locked_until TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS otp_codes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        phone VARCHAR(20) NOT NULL,
        code VARCHAR(6) NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        used BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS wallets (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        balance_kes NUMERIC(12,2) DEFAULT 0.00,
        balance_usdt NUMERIC(12,6) DEFAULT 0.000000,
        locked_balance NUMERIC(12,2) DEFAULT 0.00,
        total_earned NUMERIC(12,2) DEFAULT 0.00,
        total_withdrawn NUMERIC(12,2) DEFAULT 0.00,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS machine_tiers (
        id SERIAL PRIMARY KEY,
        name VARCHAR(50) NOT NULL UNIQUE,
        icon VARCHAR(10),
        price_kes NUMERIC(10,2) NOT NULL,
        weekly_return_pct NUMERIC(5,2) NOT NULL,
        weekly_amount_kes NUMERIC(10,2) NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        sort_order INT DEFAULT 0
      )
    `);

    await client.query(`
      ALTER TABLE machine_tiers ADD COLUMN IF NOT EXISTS name VARCHAR(50)
    `).catch(() => {});

    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_machine_tiers_name ON machine_tiers(name)
    `);

    await client.query(`
      INSERT INTO machine_tiers (name, icon, price_kes, weekly_return_pct, weekly_amount_kes, sort_order)
      VALUES
        ('Bronze Rig',  '🔩', 500,   15, 75,   1),
        ('Silver Rig',  '⚙️', 2000,  17, 340,  2),
        ('Gold Rig',    '🏆', 5000,  18, 900,  3),
        ('Diamond Rig', '💎', 15000, 20, 3000, 4)
      ON CONFLICT (name) DO NOTHING
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_machines (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        tier_id INT NOT NULL REFERENCES machine_tiers(id),
        purchased_at TIMESTAMPTZ DEFAULT NOW(),
        last_payout_at TIMESTAMPTZ,
        next_payout_at TIMESTAMPTZ DEFAULT NOW() + INTERVAL '7 days',
        total_paid_out NUMERIC(12,2) DEFAULT 0.00,
        is_active BOOLEAN DEFAULT TRUE
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS machine_fractions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        machine_id UUID NOT NULL REFERENCES user_machines(id),
        seller_id UUID NOT NULL REFERENCES users(id),
        buyer_id UUID REFERENCES users(id),
        pct_for_sale NUMERIC(5,2) NOT NULL,
        asking_price NUMERIC(10,2) NOT NULL,
        status VARCHAR(20) DEFAULT 'listed',
        listed_at TIMESTAMPTZ DEFAULT NOW(),
        sold_at TIMESTAMPTZ
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS payouts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        machine_id UUID NOT NULL REFERENCES user_machines(id),
        amount_kes NUMERIC(10,2) NOT NULL,
        payout_week DATE NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        processed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS referrals (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        referrer_id UUID NOT NULL REFERENCES users(id),
        referred_id UUID NOT NULL REFERENCES users(id),
        machine_id UUID REFERENCES user_machines(id),
        purchase_amount NUMERIC(10,2),
        commission_pct NUMERIC(5,2) DEFAULT 8.00,
        commission_amt NUMERIC(10,2),
        status VARCHAR(20) DEFAULT 'pending',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        paid_at TIMESTAMPTZ
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS transactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        type VARCHAR(40) NOT NULL,
        amount_kes NUMERIC(12,2) NOT NULL,
        direction VARCHAR(10) NOT NULL CHECK (direction IN ('credit','debit')),
        balance_before NUMERIC(12,2) NOT NULL,
        balance_after NUMERIC(12,2) NOT NULL,
        reference VARCHAR(100),
        description TEXT,
        idempotency_key VARCHAR(100) UNIQUE,
        status VARCHAR(20) DEFAULT 'completed',
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS deposits (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        method VARCHAR(20) NOT NULL,
        amount_kes NUMERIC(12,2) NOT NULL,
        external_ref VARCHAR(100) UNIQUE,
        status VARCHAR(20) DEFAULT 'pending',
        confirmed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS withdrawals (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        method VARCHAR(20) NOT NULL,
        amount_kes NUMERIC(12,2) NOT NULL,
        fee_kes NUMERIC(8,2) DEFAULT 0.00,
        net_amount NUMERIC(12,2) NOT NULL,
        destination VARCHAR(100),
        status VARCHAR(20) DEFAULT 'pending',
        approved_by UUID,
        processed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS spin_prizes (
        id SERIAL PRIMARY KEY,
        label VARCHAR(50) NOT NULL,
        prize_type VARCHAR(20) NOT NULL,
        cash_amount NUMERIC(10,2),
        rig_tier_id INT REFERENCES machine_tiers(id),
        ticket_count INT,
        probability_weight INT DEFAULT 10,
        is_active BOOLEAN DEFAULT TRUE
      )
    `);

    await client.query(`
      INSERT INTO spin_prizes (label, prize_type, cash_amount, probability_weight)
      VALUES
        ('KES 1,000', 'cash', 1000, 5),
        ('KES 500',   'cash', 500,  10),
        ('KES 300',   'cash', 300,  15),
        ('KES 200',   'cash', 200,  20),
        ('KES 100',   'cash', 100,  25),
        ('Try Again', 'empty', null, 30),
        ('2x Tickets','tickets', null, 12),
        ('Try Again', 'empty', null, 30)
      ON CONFLICT DO NOTHING
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS spin_tickets (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        source VARCHAR(40),
        used BOOLEAN DEFAULT FALSE,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS spin_results (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        ticket_id UUID NOT NULL REFERENCES spin_tickets(id),
        prize_id INT NOT NULL REFERENCES spin_prizes(id),
        prize_claimed BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS login_streaks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID UNIQUE NOT NULL REFERENCES users(id),
        current_streak INT DEFAULT 0,
        longest_streak INT DEFAULT 0,
        last_login_date DATE,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_badges (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        badge_key VARCHAR(50) NOT NULL,
        badge_name VARCHAR(100),
        earned_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_id, badge_key)
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        title VARCHAR(100) NOT NULL,
        body TEXT,
        type VARCHAR(40),
        read BOOLEAN DEFAULT FALSE,
        sent_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS admins (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        username VARCHAR(50) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role VARCHAR(20) DEFAULT 'admin',
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS audit_log (
        id BIGSERIAL PRIMARY KEY,
        actor_id UUID,
        actor_type VARCHAR(20) DEFAULT 'user',
        action VARCHAR(100) NOT NULL,
        target_table VARCHAR(50),
        target_id UUID,
        old_value JSONB,
        new_value JSONB,
        ip_address TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Indexes
    await client.query(`CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_users_referral ON users(referral_code)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_user_machines_next_payout ON user_machines(next_payout_at) WHERE is_active = TRUE`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id) WHERE read = FALSE`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_spin_tickets_user ON spin_tickets(user_id) WHERE used = FALSE`);

    // Seed test user in dev
    if (process.env.NODE_ENV === "development") {
      const existing = await client.query(`SELECT id FROM users WHERE phone = '+254700000000'`);
      if (existing.rows.length === 0) {
        const userRes = await client.query(`
          INSERT INTO users (phone, full_name, referral_code)
          VALUES ('+254700000000', 'Test User', 'TEST2025')
          ON CONFLICT DO NOTHING
          RETURNING id
        `);
        if (userRes.rows.length > 0) {
          const userId = userRes.rows[0].id;
          await client.query(`
            INSERT INTO wallets (user_id, balance_kes)
            VALUES ($1, 10000.00)
            ON CONFLICT DO NOTHING
          `, [userId]);
          await client.query(`
            INSERT INTO login_streaks (user_id) VALUES ($1) ON CONFLICT DO NOTHING
          `, [userId]);
        }
      }
    }

    await client.query("COMMIT");
    logger.info("Database migrations completed successfully");
  } catch (err) {
    await client.query("ROLLBACK");
    logger.error({ err }, "Migration failed");
    throw err;
  } finally {
    client.release();
  }
}

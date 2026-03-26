import {
  pgTable,
  uuid,
  varchar,
  boolean,
  integer,
  numeric,
  text,
  timestamp,
  date,
  bigserial,
  serial,
  jsonb,
  index,
  unique,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const users = pgTable(
  "users",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    phone: varchar("phone", { length: 20 }).unique().notNull(),
    fullName: varchar("full_name", { length: 100 }).notNull(),
    referralCode: varchar("referral_code", { length: 12 }).unique().notNull(),
    referredBy: uuid("referred_by"),
    fcmToken: text("fcm_token"),
    kycVerified: boolean("kyc_verified").default(false),
    isActive: boolean("is_active").default(true),
    loginAttempts: integer("login_attempts").default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).default(
      sql`NOW()`
    ),
    updatedAt: timestamp("updated_at", { withTimezone: true }).default(
      sql`NOW()`
    ),
  },
  (t) => [
    index("idx_users_phone").on(t.phone),
    index("idx_users_referral").on(t.referralCode),
  ]
);

export const otpCodes = pgTable("otp_codes", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  phone: varchar("phone", { length: 20 }).notNull(),
  code: varchar("code", { length: 6 }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  used: boolean("used").default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

export const refreshTokens = pgTable("refresh_tokens", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

export const wallets = pgTable("wallets", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .unique()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  balanceKes: numeric("balance_kes", { precision: 12, scale: 2 }).default(
    "0.00"
  ),
  balanceUsdt: numeric("balance_usdt", { precision: 12, scale: 6 }).default(
    "0.000000"
  ),
  lockedBalance: numeric("locked_balance", { precision: 12, scale: 2 }).default(
    "0.00"
  ),
  totalEarned: numeric("total_earned", { precision: 12, scale: 2 }).default(
    "0.00"
  ),
  totalWithdrawn: numeric("total_withdrawn", {
    precision: 12,
    scale: 2,
  }).default("0.00"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

export const machineTiers = pgTable("machine_tiers", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 50 }).notNull(),
  icon: varchar("icon", { length: 10 }),
  priceKes: numeric("price_kes", { precision: 10, scale: 2 }).notNull(),
  weeklyReturnPct: numeric("weekly_return_pct", {
    precision: 5,
    scale: 2,
  }).notNull(),
  weeklyAmountKes: numeric("weekly_amount_kes", {
    precision: 10,
    scale: 2,
  }).notNull(),
  isActive: boolean("is_active").default(true),
  sortOrder: integer("sort_order").default(0),
});

export const userMachines = pgTable("user_machines", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  tierId: integer("tier_id")
    .notNull()
    .references(() => machineTiers.id),
  purchasedAt: timestamp("purchased_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
  lastPayoutAt: timestamp("last_payout_at", { withTimezone: true }),
  nextPayoutAt: timestamp("next_payout_at", { withTimezone: true }).default(
    sql`NOW() + INTERVAL '7 days'`
  ),
  totalPaidOut: numeric("total_paid_out", { precision: 12, scale: 2 }).default(
    "0.00"
  ),
  isActive: boolean("is_active").default(true),
});

export const machineFractions = pgTable("machine_fractions", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  machineId: uuid("machine_id")
    .notNull()
    .references(() => userMachines.id),
  sellerId: uuid("seller_id")
    .notNull()
    .references(() => users.id),
  buyerId: uuid("buyer_id").references(() => users.id),
  pctForSale: numeric("pct_for_sale", { precision: 5, scale: 2 }).notNull(),
  askingPrice: numeric("asking_price", { precision: 10, scale: 2 }).notNull(),
  status: varchar("status", { length: 20 }).default("listed"),
  listedAt: timestamp("listed_at", { withTimezone: true }).default(sql`NOW()`),
  soldAt: timestamp("sold_at", { withTimezone: true }),
});

export const payouts = pgTable("payouts", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  machineId: uuid("machine_id")
    .notNull()
    .references(() => userMachines.id),
  amountKes: numeric("amount_kes", { precision: 10, scale: 2 }).notNull(),
  payoutWeek: date("payout_week").notNull(),
  status: varchar("status", { length: 20 }).default("pending"),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

export const referrals = pgTable("referrals", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  referrerId: uuid("referrer_id")
    .notNull()
    .references(() => users.id),
  referredId: uuid("referred_id")
    .notNull()
    .references(() => users.id),
  machineId: uuid("machine_id").references(() => userMachines.id),
  purchaseAmount: numeric("purchase_amount", { precision: 10, scale: 2 }),
  commissionPct: numeric("commission_pct", { precision: 5, scale: 2 }).default(
    "8.00"
  ),
  commissionAmt: numeric("commission_amt", { precision: 10, scale: 2 }),
  status: varchar("status", { length: 20 }).default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
  paidAt: timestamp("paid_at", { withTimezone: true }),
});

export const transactions = pgTable("transactions", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  type: varchar("type", { length: 40 }).notNull(),
  amountKes: numeric("amount_kes", { precision: 12, scale: 2 }).notNull(),
  direction: varchar("direction", { length: 10 }).notNull(),
  balanceBefore: numeric("balance_before", { precision: 12, scale: 2 }).notNull(),
  balanceAfter: numeric("balance_after", { precision: 12, scale: 2 }).notNull(),
  reference: varchar("reference", { length: 100 }),
  description: text("description"),
  idempotencyKey: varchar("idempotency_key", { length: 100 }).unique(),
  status: varchar("status", { length: 20 }).default("completed"),
  createdAt: timestamp("created_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

export const deposits = pgTable("deposits", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  method: varchar("method", { length: 20 }).notNull(),
  amountKes: numeric("amount_kes", { precision: 12, scale: 2 }).notNull(),
  externalRef: varchar("external_ref", { length: 100 }).unique(),
  status: varchar("status", { length: 20 }).default("pending"),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

export const withdrawals = pgTable("withdrawals", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  method: varchar("method", { length: 20 }).notNull(),
  amountKes: numeric("amount_kes", { precision: 12, scale: 2 }).notNull(),
  feeKes: numeric("fee_kes", { precision: 8, scale: 2 }).default("0.00"),
  netAmount: numeric("net_amount", { precision: 12, scale: 2 }).notNull(),
  destination: varchar("destination", { length: 100 }),
  status: varchar("status", { length: 20 }).default("pending"),
  approvedBy: uuid("approved_by"),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

export const spinPrizes = pgTable("spin_prizes", {
  id: serial("id").primaryKey(),
  label: varchar("label", { length: 50 }).notNull(),
  prizeType: varchar("prize_type", { length: 20 }).notNull(),
  cashAmount: numeric("cash_amount", { precision: 10, scale: 2 }),
  rigTierId: integer("rig_tier_id").references(() => machineTiers.id),
  ticketCount: integer("ticket_count"),
  probabilityWeight: integer("probability_weight").default(10),
  isActive: boolean("is_active").default(true),
});

export const spinTickets = pgTable(
  "spin_tickets",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    source: varchar("source", { length: 40 }),
    used: boolean("used").default(false),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).default(
      sql`NOW()`
    ),
  },
  (t) => [index("idx_spin_tickets_user").on(t.userId)]
);

export const spinResults = pgTable("spin_results", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  ticketId: uuid("ticket_id")
    .notNull()
    .references(() => spinTickets.id),
  prizeId: integer("prize_id")
    .notNull()
    .references(() => spinPrizes.id),
  prizeClaimed: boolean("prize_claimed").default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

export const loginStreaks = pgTable("login_streaks", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .unique()
    .notNull()
    .references(() => users.id),
  currentStreak: integer("current_streak").default(0),
  longestStreak: integer("longest_streak").default(0),
  lastLoginDate: date("last_login_date"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

export const userBadges = pgTable(
  "user_badges",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    badgeKey: varchar("badge_key", { length: 50 }).notNull(),
    badgeName: varchar("badge_name", { length: 100 }),
    earnedAt: timestamp("earned_at", { withTimezone: true }).default(
      sql`NOW()`
    ),
  },
  (t) => [unique("user_badge_unique").on(t.userId, t.badgeKey)]
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    title: varchar("title", { length: 100 }).notNull(),
    body: text("body"),
    type: varchar("type", { length: 40 }),
    read: boolean("read").default(false),
    sentAt: timestamp("sent_at", { withTimezone: true }).default(sql`NOW()`),
  },
  (t) => [index("idx_notifications_user").on(t.userId)]
);

export const admins = pgTable("admins", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  username: varchar("username", { length: 50 }).unique().notNull(),
  passwordHash: text("password_hash").notNull(),
  role: varchar("role", { length: 20 }).default("admin"),
  createdAt: timestamp("created_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

export const auditLog = pgTable("audit_log", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  actorId: uuid("actor_id"),
  actorType: varchar("actor_type", { length: 20 }).default("user"),
  action: varchar("action", { length: 100 }).notNull(),
  targetTable: varchar("target_table", { length: 50 }),
  targetId: uuid("target_id"),
  oldValue: jsonb("old_value"),
  newValue: jsonb("new_value"),
  ipAddress: text("ip_address"),
  createdAt: timestamp("created_at", { withTimezone: true }).default(
    sql`NOW()`
  ),
});

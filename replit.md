# BitFarm - Crypto Mining Rewards App

## Overview

BitFarm is a complete crypto/digital mining rewards mobile app built with Expo React Native, Express API server, and PostgreSQL.

## Stack

- **Monorepo**: pnpm workspaces, TypeScript
- **Mobile**: Expo (React Native), Expo Router, React Query
- **API**: Express 5, Node 24
- **Database**: PostgreSQL (raw pool via `@workspace/db`)
- **Auth**: SMS OTP + JWT + refresh tokens (cookie-based)
- **API Design**: OpenAPI spec + Orval codegen → React Query hooks + Zod schemas
- **Build**: esbuild

## Structure

```text
artifacts/
├── api-server/          # Express API (port 8080)
│   └── src/
│       ├── app.ts       # Main express app with middleware
│       ├── routes/      # auth, user, machines, wallet, referrals, spin, streak, badges, admin
│       ├── lib/         # db-migrate, tokens, notifications, logger
│       ├── middleware/  # auth.ts (JWT validation)
│       └── jobs/        # payouts.ts (weekly payout cron)
└── mobile/              # Expo React Native app
    ├── app/
    │   ├── index.tsx           # Welcome/splash screen
    │   ├── (auth)/             # login, register, otp, profile-setup
    │   └── (tabs)/             # Dashboard, Machines, Wallet, Spin, Referrals, Profile
    ├── context/
    │   └── AuthContext.tsx     # JWT auth context + AsyncStorage
    └── constants/
        └── colors.ts           # Dark gold design system

lib/
├── api-spec/            # OpenAPI spec (openapi.yaml) + Orval config
├── api-client-react/    # Generated React Query hooks (useGetDashboard, etc.)
├── api-zod/             # Generated Zod validation schemas
└── db/                  # PostgreSQL connection pool
```

## Key Features

1. **Auth**: Phone OTP login → JWT access token + HTTP-only refresh cookie. Dev mode returns OTP in response body.
2. **Machines**: 6 mining tiers, weekly payouts (% return), auto-payout cron job (daily 5AM UTC).
3. **Wallet**: M-Pesa deposit (STK push sandbox), USDT/M-Pesa withdrawal, full transaction history.
4. **Referrals**: 8% commission on referee's machine purchases. Referral code + link sharing.
5. **Spin Wheel**: Tickets earned via machine purchases + daily login. 8-segment wheel with cash prizes.
6. **Streak**: Daily check-in with streak counter and bonus ticket awards.
7. **Badges**: Achievement system (first machine, big earner, streak milestones, referral boss, etc.).
8. **Notifications**: In-app notification center with read/unread tracking.
9. **Admin**: Separate admin auth + dashboard endpoint (aggregated stats).

## Design System

- Background: `#0a0a1a` (dark navy)
- Card: `#111225`
- Gold: `#f0a500`
- Orange: `#ff6b35`
- Success: `#4caf50`
- Danger: `#f44336`
- Font: Inter (via @expo-google-fonts/inter)

## Environment Variables

- `DATABASE_URL` – PostgreSQL connection string
- `JWT_SECRET` – JWT signing secret
- `REFRESH_TOKEN_SECRET` – Refresh token secret
- `EXPO_PUBLIC_DOMAIN` – API server domain for mobile requests

## Test User

- Phone: `+254700000000`
- Name: `Test User`
- Referral code: `TEST2025`
- Balance: KES 10,000
- OTP: returned in dev mode response body (field: `otp`)

## Codegen

Run `pnpm --filter @workspace/api-spec run codegen` to regenerate hooks after editing `lib/api-spec/openapi.yaml`.

## Workflows

- `artifacts/api-server: API Server` – Express API (builds then starts)
- `artifacts/mobile: expo` – Expo dev server

## Database Migrations

Auto-run on API server startup via `runMigrations()` in `lib/db-migrate.ts`. Uses `CREATE TABLE IF NOT EXISTS` — safe to re-run.

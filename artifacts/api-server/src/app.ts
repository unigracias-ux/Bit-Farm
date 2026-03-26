import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { runMigrations } from "./lib/db-migrate";

const app: Express = express();

// Trust proxy (for Replit's reverse proxy)
app.set("trust proxy", 1);

// Security headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

// Logging
app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  })
);

// CORS
app.use(cors({
  origin: true,
  credentials: true,
}));

// Rate limiting
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(globalLimiter);
app.use("/api/auth", authLimiter);

// Body parsing
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use("/api", router);

// Run migrations on startup
runMigrations().catch((err) => {
  logger.error({ err }, "Failed to run migrations");
  process.exit(1);
});

// Setup cron jobs
import cron from "node-cron";
import { runPayouts } from "./jobs/payouts";

// Run daily at 8 AM EAT (UTC+3) = 5 AM UTC
cron.schedule("0 5 * * *", async () => {
  logger.info("Running scheduled payout job");
  await runPayouts();
});

export default app;

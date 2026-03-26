import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import userRouter from "./user";
import machinesRouter from "./machines";
import walletRouter from "./wallet";
import referralsRouter from "./referrals";
import spinRouter from "./spin";
import streakRouter from "./streak";
import badgesRouter from "./badges";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/user", userRouter);
router.use("/machines", machinesRouter);
router.use("/wallet", walletRouter);
router.use("/referrals", referralsRouter);
router.use("/spin", spinRouter);
router.use("/streak", streakRouter);
router.use("/badges", badgesRouter);
router.use("/admin", adminRouter);

export default router;

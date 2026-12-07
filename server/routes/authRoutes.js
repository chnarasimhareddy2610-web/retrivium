import { Router } from "express";
import rateLimit from "express-rate-limit";
import { loginSchema, registerSchema } from "../validators/authValidators.js";
import { validateBody } from "../middleware/validate.js";
import { verifyOrigin } from "../middleware/verifyOrigin.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { login, logout, me, refresh, register } from "../controllers/authController.js";

/**
 * Auth routes. Every state-changing endpoint is origin-checked and separately
 * rate limited; the access-token-protected route is the only one that reads
 * `req.user`.
 */

const rateLimitBody = (message) => ({
  success: false,
  error: { message, code: "RATE_LIMITED" },
});

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitBody("Too many registration attempts. Please try again later."),
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: rateLimitBody("Too many sign-in attempts. Please try again later."),
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitBody("Too many token refreshes. Please try again later."),
});

const router = Router();

router.post("/register", registerLimiter, verifyOrigin, validateBody(registerSchema), register);
router.post("/login", loginLimiter, verifyOrigin, validateBody(loginSchema), login);
router.post("/refresh", refreshLimiter, verifyOrigin, refresh);
router.post("/logout", verifyOrigin, logout);
router.get("/me", requireAuth, me);

export default router;

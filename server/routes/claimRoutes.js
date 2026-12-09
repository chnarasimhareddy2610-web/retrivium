import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireRole } from "../middleware/requireRole.js";
import { verifyOrigin } from "../middleware/verifyOrigin.js";
import { validateBody } from "../middleware/validate.js";
import {
  createClaim,
  getClaims,
  approveClaim,
  rejectClaim,
} from "../services/claimService.js";
import { claimCreateSchema, claimFeedbackSchema } from "../validators/claimValidators.js";

const router = Router();

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const claims = await getClaims(req.query, req.user);
    res.json({ success: true, data: { claims } });
  } catch (error) {
    next(error);
  }
});

router.post(
  "/",
  requireAuth,
  verifyOrigin,
  validateBody(claimCreateSchema),
  async (req, res, next) => {
    try {
      const claim = await createClaim(req.validatedBody, req.user);
      res.status(201).json({ success: true, data: { claim } });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/:id/approve",
  requireAuth,
  requireRole("security", "admin"),
  verifyOrigin,
  async (req, res, next) => {
    try {
      const claim = await approveClaim(req.params.id, req.user);
      res.json({ success: true, data: { claim } });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/:id/reject",
  requireAuth,
  requireRole("security", "admin"),
  verifyOrigin,
  // A rejection carries only optional feedback; it must not require the
  // claimant's evidence fields that claimCreateSchema demands.
  validateBody(claimFeedbackSchema),
  async (req, res, next) => {
    try {
      const claim = await rejectClaim(req.params.id, req.validatedBody.rejectionReason, req.user);
      res.json({ success: true, data: { claim } });
    } catch (error) {
      next(error);
    }
  },
);

export default router;

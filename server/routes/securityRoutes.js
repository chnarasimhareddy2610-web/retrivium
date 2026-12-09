import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireRole } from "../middleware/requireRole.js";
import { verifyOrigin } from "../middleware/verifyOrigin.js";
import { validateBody } from "../middleware/validate.js";
import { listItems } from "../services/itemService.js";
import { getClaims } from "../services/claimService.js";
import {
  performHandover,
  getHandoverByItemId,
} from "../services/handoverService.js";
import { handoverSchema } from "../validators/handoverValidators.js";

const router = Router();

router.get(
  "/items",
  requireAuth,
  requireRole("security", "admin"),
  async (req, res, next) => {
    try {
      // Staff see the whole item set. The console filters by recovery stage on
      // the client, and handed-over items are `resolved` (not `found`), so
      // forcing a status here would empty the "Handed Over" tab.
      const items = await listItems(req.query, null);
      res.json({ success: true, data: items });
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  "/claims",
  requireAuth,
  requireRole("security", "admin"),
  async (req, res, next) => {
    try {
      const claims = await getClaims(req.query, req.user);
      res.json({ success: true, data: { claims } });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/items/:id/handover",
  requireAuth,
  requireRole("security", "admin"),
  verifyOrigin,
  validateBody(handoverSchema),
  async (req, res, next) => {
    try {
      const handover = await performHandover(
        req.params.id,
        req.validatedBody.claimId || null,
        req.validatedBody.receiverId,
        req.user._id,
        req.validatedBody.notes || null,
      );
      res.status(201).json({ success: true, data: { handover } });
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  "/items/:id/handover",
  requireAuth,
  requireRole("security", "admin"),
  async (req, res, next) => {
    try {
      const handover = await getHandoverByItemId(req.params.id, req.user);
      res.json({ success: true, data: { handover } });
    } catch (error) {
      next(error);
    }
  },
);

export default router;

import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { validateBody } from "../middleware/validate.js";
import { verifyOrigin } from "../middleware/verifyOrigin.js";
import { listItems, getItemById, createItem, updateItem } from "../services/itemService.js";
import { itemCreateSchema, itemUpdateSchema } from "../validators/itemValidators.js";

const router = Router();

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const result = await listItems(req.query, req.user);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const item = await getItemById(req.params.id, req.user);
    res.json({ success: true, data: { item } });
  } catch (error) {
    next(error);
  }
});

router.post(
  "/",
  requireAuth,
  verifyOrigin,
  validateBody(itemCreateSchema),
  async (req, res, next) => {
    try {
      const item = await createItem(req.validatedBody, req.user);
      res.status(201).json({ success: true, data: { item } });
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  "/:id",
  requireAuth,
  verifyOrigin,
  validateBody(itemUpdateSchema),
  async (req, res, next) => {
    try {
      const item = await updateItem(req.params.id, req.validatedBody, req.user);
      res.json({ success: true, data: { item } });
    } catch (error) {
      next(error);
    }
  },
);

export default router;

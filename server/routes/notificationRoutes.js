import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  getUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "../services/notificationService.js";

const router = Router();

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const notifications = await getUserNotifications(req.user._id);
    res.json({ success: true, data: { notifications } });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/read", requireAuth, async (req, res, next) => {
  try {
    const notification = await markNotificationRead(req.params.id, req.user._id);
    res.json({ success: true, data: { notification } });
  } catch (error) {
    next(error);
  }
});

router.post("/read-all", requireAuth, async (req, res, next) => {
  try {
    const result = await markAllNotificationsRead(req.user._id);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

export default router;

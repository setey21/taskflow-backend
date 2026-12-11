import express from 'express';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from '../controllers/notificationController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  notificationIdRules,
  notificationListRules,
  validateNotificationRequest
} from '../validators/notificationValidator.js';

const router = express.Router();
router.use(authenticate);
router.get('/', notificationListRules, validateNotificationRequest, listNotifications);
router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', notificationIdRules, validateNotificationRequest, markNotificationRead);

export default router;

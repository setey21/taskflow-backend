import express from 'express';
import { getDashboard, listActivity } from '../controllers/analyticsController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { query, validationResult } from 'express-validator';

const activityRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be positive.').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100.').toInt()
];

function validateActivity(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return response.status(422).json({
      success: false,
      message: 'Invalid activity request.',
      details: errors.array().map(({ path, msg }) => ({ field: path, message: msg }))
    });
  }
  return next();
}

const router = express.Router();
router.use(authenticate);
router.get('/dashboard', getDashboard);
router.get('/activity', activityRules, validateActivity, listActivity);

export default router;

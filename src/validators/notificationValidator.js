import { param, query, validationResult } from 'express-validator';

export const notificationListRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be positive.').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100.').toInt(),
  query('unreadOnly').optional().isBoolean().withMessage('unreadOnly must be true or false.')
];
export const notificationIdRules = [
  param('id').isInt({ min: 1 }).withMessage('id must be a positive integer.')
];

export function validateNotificationRequest(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return response.status(422).json({
      success: false,
      message: 'Invalid notification request.',
      details: errors.array().map(({ path, msg }) => ({ field: path, message: msg }))
    });
  }
  return next();
}

import { body, param, query, validationResult } from 'express-validator';

const id = (field) => param(field).isInt({ min: 1 }).withMessage(`${field} must be a positive integer.`);
const content = body('content')
  .isString().withMessage('content must be a string.')
  .bail().trim()
  .notEmpty().withMessage('content is required.')
  .isLength({ max: 10000 }).withMessage('content must be at most 10000 characters.');

export const commentPathRules = [id('id')];
export const commentItemPathRules = [id('id'), id('commentId')];
export const createCommentRules = [id('id'), content];
export const updateCommentRules = [id('id'), id('commentId'), content];
export const commentListRules = [
  id('id'),
  query('page').optional().isInt({ min: 1 }).withMessage('page must be positive.').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100.').toInt()
];

export function validateCommentRequest(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return response.status(422).json({
      success: false,
      message: 'Invalid comment request.',
      details: errors.array().map(({ path, msg }) => ({ field: path, message: msg }))
    });
  }
  return next();
}

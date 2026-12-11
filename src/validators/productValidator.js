import { body, param, query, validationResult } from 'express-validator';

const MAX_DATABASE_ID = '9223372036854775807';

export const productIdRules = [
  param('id')
    .isInt({ min: 1 })
    .bail()
    .custom((value) => {
      const normalized = String(value).replace(/^0+/, '');
      return normalized.length < MAX_DATABASE_ID.length ||
        (normalized.length === MAX_DATABASE_ID.length && normalized <= MAX_DATABASE_ID);
    })
    .withMessage('id must be a positive 64-bit integer.')
];

export const createProductRules = [
  body('name')
    .isString().withMessage('name must be a string.')
    .bail()
    .trim()
    .notEmpty().withMessage('name is required.')
    .isLength({ max: 150 }).withMessage('name must be at most 150 characters.'),
  body('sku')
    .isString().withMessage('sku must be a string.')
    .bail()
    .trim()
    .notEmpty().withMessage('sku is required.')
    .isLength({ max: 64 }).withMessage('sku must be at most 64 characters.'),
  body('description')
    .optional({ nullable: true })
    .isString().withMessage('description must be a string.')
    .bail()
    .trim()
    .isLength({ max: 5000 })
    .withMessage('description must be at most 5000 characters.'),
  body('category')
    .optional({ nullable: true })
    .isString().withMessage('category must be a string.')
    .bail()
    .trim()
    .isLength({ max: 100 })
    .withMessage('category must be at most 100 characters.')
    .customSanitizer((value) => value || null),
  body('price')
    .isFloat({ min: 0 }).withMessage('price must be a non-negative number.')
    .bail()
    .toFloat(),
  body('quantity')
    .isInt({ min: 0 }).withMessage('quantity must be a non-negative integer.')
    .bail()
    .toInt(),
  body('isActive')
    .custom((_, { req }) => !Object.hasOwn(req.body ?? {}, 'isActive'))
    .withMessage('Use the status endpoint to change isActive.')
];

export const productListRules = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('page must be a positive integer.')
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be an integer between 1 and 100.')
    .toInt(),
  query('search')
    .optional()
    .isString().withMessage('search must be a string.')
    .bail()
    .trim()
    .isLength({ max: 100 }).withMessage('search must be at most 100 characters.'),
  query('category')
    .optional()
    .isString().withMessage('category must be a string.')
    .bail()
    .trim()
    .isLength({ max: 100 }).withMessage('category must be at most 100 characters.'),
  query('sortBy')
    .optional()
    .isIn(['name', 'sku', 'category', 'price', 'quantity', 'createdAt'])
    .withMessage('sortBy is not supported.'),
  query('order')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('order must be asc or desc.')
];

export const productStatusRules = [
  ...productIdRules,
  body('isActive')
    .isBoolean({ strict: true })
    .withMessage('isActive must be a boolean.')
    .bail()
    .toBoolean()
];

export function validateProductRequest(request, response, next) {
  const errors = validationResult(request);

  if (!errors.isEmpty()) {
    return response.status(422).json({
      success: false,
      message: 'Invalid product data.',
      details: errors.array().map(({ path, msg }) => ({
        field: path,
        message: msg
      }))
    });
  }

  return next();
}

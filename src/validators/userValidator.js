import { body, param, query, validationResult } from 'express-validator';

const MAX_DATABASE_ID = '9223372036854775807';

export const userIdRules = [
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

export const createUserRules = [
  body('fullName')
    .isString().withMessage('fullName must be a string.')
    .bail()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('fullName must be between 2 and 100 characters.'),
  body('email')
    .isString().withMessage('email must be a string.')
    .bail()
    .trim()
    .isEmail().withMessage('email must be a valid email address.')
    .isLength({ max: 255 })
    .withMessage('email must be at most 255 characters.'),
  body('password')
    .isString().withMessage('password must be a string.')
    .bail()
    .isLength({ min: 8 })
    .withMessage('password must be at least 8 characters.')
    .bail()
    .custom((password) => Buffer.byteLength(password, 'utf8') <= 72)
    .withMessage('password must be no more than 72 bytes.'),
  body('role')
    .custom((_, { req }) => !Object.hasOwn(req.body ?? {}, 'role'))
    .withMessage('role cannot be assigned during user creation.')
];

export const updateUserRules = [
  ...userIdRules,
  body('fullName')
    .isString().withMessage('fullName must be a string.')
    .bail()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('fullName must be between 2 and 100 characters.'),
  body('email')
    .isString().withMessage('email must be a string.')
    .bail()
    .trim()
    .isEmail().withMessage('email must be a valid email address.')
    .isLength({ max: 255 })
    .withMessage('email must be at most 255 characters.'),
  body('role')
    .custom((_, { req }) => !Object.hasOwn(req.body ?? {}, 'role'))
    .withMessage('Use the role endpoint to change a user role.'),
  body('password')
    .custom((_, { req }) => !Object.hasOwn(req.body ?? {}, 'password'))
    .withMessage('Password cannot be changed through this endpoint.')
];

export const userListRules = [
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
    .isLength({ max: 100 }).withMessage('search must be at most 100 characters.')
];

export const userRoleRules = [
  ...userIdRules,
  body('role')
    .isString().withMessage('role must be a string.')
    .bail()
    .toUpperCase()
    .isIn(['USER', 'ADMIN'])
    .withMessage('role must be USER or ADMIN.')
];

export const userStatusRules = [
  ...userIdRules,
  body('isActive')
    .isBoolean({ strict: true })
    .withMessage('isActive must be a boolean.')
    .bail()
    .toBoolean()
];

export function validateUserRequest(request, response, next) {
  const errors = validationResult(request);

  if (!errors.isEmpty()) {
    return response.status(422).json({
      success: false,
      message: 'Invalid user data.',
      details: errors.array().map(({ path, msg }) => ({
        field: path,
        message: msg
      }))
    });
  }

  return next();
}

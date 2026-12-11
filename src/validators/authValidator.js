import { body, validationResult } from 'express-validator';

export const registrationRules = [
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
    .withMessage('role is assigned by the system.')
];

export const loginRules = [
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
    .notEmpty().withMessage('password is required.')
    .bail()
    .custom((password) => Buffer.byteLength(password, 'utf8') <= 72)
    .withMessage('password must be no more than 72 bytes.')
];

export function validateRegistration(request, response, next) {
  const errors = validationResult(request);

  if (!errors.isEmpty()) {
    return response.status(400).json({
      error: 'Invalid registration data.',
      details: errors.array().map(({ path, msg }) => ({
        field: path,
        message: msg
      }))
    });
  }

  return next();
}

export function validateLogin(request, response, next) {
  const errors = validationResult(request);

  if (!errors.isEmpty()) {
    return response.status(400).json({
      error: 'Invalid login data.',
      details: errors.array().map(({ path, msg }) => ({
        field: path,
        message: msg
      }))
    });
  }

  return next();
}

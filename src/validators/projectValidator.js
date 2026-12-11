import { body, param, query, validationResult } from 'express-validator';

const MAX_ID = '9223372036854775807';
const idRule = (field) => param(field)
  .isInt({ min: 1 })
  .bail()
  .custom((value) => {
    const normalized = String(value).replace(/^0+/, '');
    return normalized.length < MAX_ID.length ||
      (normalized.length === MAX_ID.length && normalized <= MAX_ID);
  })
  .withMessage(`${field} must be a positive 64-bit integer.`);

const projectFields = [
  body('name')
    .isString().withMessage('name must be a string.')
    .bail().trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('name must be between 1 and 200 characters.'),
  body('description')
    .optional({ nullable: true })
    .isString().withMessage('description must be a string.')
    .bail().trim()
    .isLength({ max: 5000 })
    .withMessage('description must be at most 5000 characters.')
    .customSanitizer((value) => value || null),
  body('startDate')
    .optional({ nullable: true })
    .isISO8601({ strict: true })
    .withMessage('startDate must be a valid ISO date.')
    .toDate(),
  body('dueDate')
    .optional({ nullable: true })
    .isISO8601({ strict: true })
    .withMessage('dueDate must be a valid ISO date.')
    .toDate()
];

export const projectIdRules = [idRule('projectId')];
export const projectMemberIdRules = [idRule('projectId'), idRule('userId')];
export const createProjectRules = [...projectFields];
export const updateProjectRules = [idRule('projectId'), ...projectFields];
export const projectListRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be positive.').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100.').toInt(),
  query('search').optional().isString().trim().isLength({ max: 100 })
    .withMessage('search must be at most 100 characters.')
];
export const addProjectMemberRules = [
  idRule('projectId'),
  body('userId').isInt({ min: 1 }).withMessage('userId must be a positive integer.'),
  body('role').isIn(['MANAGER', 'MEMBER', 'VIEWER'])
    .withMessage('role must be MANAGER, MEMBER, or VIEWER.')
];
export const updateProjectMemberRules = [
  ...projectMemberIdRules,
  body('role').isIn(['MANAGER', 'MEMBER', 'VIEWER', 'OWNER'])
    .withMessage('role must be OWNER, MANAGER, MEMBER, or VIEWER.')
];
export const createLabelRules = [
  idRule('projectId'),
  body('name').isString().trim().isLength({ min: 1, max: 80 })
    .withMessage('name must be between 1 and 80 characters.'),
  body('color').optional({ nullable: true }).matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('color must be a six-digit hex color.')
];
export const updateLabelRules = [
  idRule('labelId'),
  body('name').isString().trim().isLength({ min: 1, max: 80 })
    .withMessage('name must be between 1 and 80 characters.'),
  body('color').optional({ nullable: true }).matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('color must be a six-digit hex color.')
];
export const labelIdRules = [idRule('projectId'), idRule('taskId'), idRule('labelId')];
export const projectLabelIdRules = [idRule('projectId'), idRule('labelId')];

export function validateProjectRequest(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return response.status(422).json({
      success: false,
      message: 'Invalid project request.',
      details: errors.array().map(({ path, msg }) => ({ field: path, message: msg }))
    });
  }
  return next();
}

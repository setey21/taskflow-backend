import { body, param, query, validationResult } from 'express-validator';

const MAX_DATABASE_ID = '9223372036854775807';
const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CANCELLED'];
const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

function idRule(field) {
  return param(field)
    .isInt({ min: 1 })
    .bail()
    .custom((value) => {
      const normalized = String(value).replace(/^0+/, '');
      return normalized.length < MAX_DATABASE_ID.length ||
        (normalized.length === MAX_DATABASE_ID.length && normalized <= MAX_DATABASE_ID);
    })
    .withMessage(`${field} must be a positive 64-bit integer.`);
}

export const taskIdRules = [idRule('id')];
export const projectTaskIdRules = [idRule('projectId')];

const immutableTaskFields = [
  ...['assigned_to', 'project_id', 'created_by', 'createdBy', 'userId'].map((field) =>
    body(field).custom((_, { req }) => !Object.hasOwn(req.body ?? {}, field))
      .withMessage(`${field} cannot be set in this request.`)
  )
];
const ownerFields = [
  ...immutableTaskFields,
  body('assignedTo').custom((_, { req }) => !Object.hasOwn(req.body ?? {}, 'assignedTo'))
    .withMessage('Use the assignment endpoint to assign a task.'),
  body('completed').custom((_, { req }) => !Object.hasOwn(req.body ?? {}, 'completed'))
    .withMessage('Use the status endpoint to change task completion.')
];
const taskAssignmentGuards = [
  ...immutableTaskFields,
  body('completed').custom((_, { req }) => !Object.hasOwn(req.body ?? {}, 'completed'))
    .withMessage('Use the status endpoint to change task completion.')
];
const taskCompletionGuards = [
  ...immutableTaskFields,
  body('assignedTo').custom((_, { req }) => !Object.hasOwn(req.body ?? {}, 'assignedTo'))
    .withMessage('Use the assignment endpoint to assign a task.')
];

const editableFields = [
  body('title')
    .optional()
    .isString().withMessage('title must be a string.')
    .bail().trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('title must be between 1 and 200 characters.'),
  body('description')
    .optional({ nullable: true })
    .isString().withMessage('description must be a string.')
    .bail().trim()
    .isLength({ max: 5000 })
    .withMessage('description must be at most 5000 characters.')
    .customSanitizer((value) => value || null),
  body('priority')
    .optional()
    .isIn(TASK_PRIORITIES)
    .withMessage('priority must be LOW, MEDIUM, HIGH, or URGENT.'),
  body('dueDate')
    .optional({ nullable: true })
    .isISO8601({ strict: true })
    .withMessage('dueDate must be a valid ISO date.')
    .toDate(),
  body('position')
    .optional()
    .isInt({ min: 0 })
    .withMessage('position must be a non-negative integer.')
    .toInt()
];

export const createTaskRules = [
  body('projectId')
    .optional()
    .isInt({ min: 1 })
    .withMessage('projectId must be a positive integer.'),
  body('title')
    .isString().withMessage('title must be a string.')
    .bail().trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('title must be between 1 and 200 characters.'),
  ...editableFields.filter((rule) => rule !== editableFields[0]),
  body('status')
    .optional()
    .isIn(TASK_STATUSES)
    .withMessage('status is not supported.'),
  ...ownerFields
];

export const updateTaskRules = [idRule('id'), ...editableFields, ...ownerFields];

export const taskStatusRules = [
  idRule('id'),
  body('status').isIn(TASK_STATUSES).withMessage('status is not supported.'),
  ...ownerFields
];

export const taskPriorityRules = [
  idRule('id'),
  body('priority').isIn(TASK_PRIORITIES).withMessage('priority is not supported.'),
  ...ownerFields
];

export const taskDueDateRules = [
  idRule('id'),
  body('dueDate').custom((value) => value === null || typeof value === 'string')
    .withMessage('dueDate must be an ISO date or null.')
    .bail()
    .if((_, { req }) => req.body?.dueDate !== null)
    .isISO8601({ strict: true })
    .withMessage('dueDate must be a valid ISO date.')
    .toDate(),
  ...ownerFields
];

export const taskAssignmentRules = [
  idRule('id'),
  body('assignedTo')
    .custom((value) => {
      if (value === null) return true;
      const normalized = String(value).replace(/^0+/, '');
      return /^\d+$/.test(String(value)) && normalized.length > 0 &&
        (normalized.length < MAX_DATABASE_ID.length ||
          (normalized.length === MAX_DATABASE_ID.length && normalized <= MAX_DATABASE_ID));
    })
    .withMessage('assignedTo must be a positive user ID or null.')
    .bail()
    .customSanitizer((value) => value === null ? null : String(value)),
  ...taskAssignmentGuards
];

export const taskCompletionRules = [
  idRule('id'),
  body('completed').isBoolean({ strict: true }).withMessage('completed must be a boolean.').toBoolean(),
  ...taskCompletionGuards
];

export const taskListRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be positive.').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100.').toInt(),
  query('search').optional().isString().trim().isLength({ max: 100 })
    .withMessage('search must be at most 100 characters.'),
  query('projectId').optional().isInt({ min: 1 }).withMessage('projectId must be positive.'),
  query('assignedTo').optional().isInt({ min: 1 }).withMessage('assignedTo must be positive.'),
  query('completed').optional().isBoolean({ strict: true })
    .withMessage('completed must be true or false.').toBoolean(),
  query('status').optional().isIn(TASK_STATUSES).withMessage('status is not supported.'),
  query('priority').optional().isIn(TASK_PRIORITIES).withMessage('priority is not supported.'),
  query('dueBefore').optional().isISO8601({ strict: true }).withMessage('dueBefore must be an ISO date.'),
  query('dueAfter').optional().isISO8601({ strict: true }).withMessage('dueAfter must be an ISO date.'),
  query('sortBy').optional().isIn(['createdAt', 'updatedAt', 'dueDate', 'title', 'priority', 'status', 'position'])
    .withMessage('sortBy is not supported.'),
  query('order').optional().isIn(['asc', 'desc']).withMessage('order must be asc or desc.')
];

export function validateTaskRequest(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return response.status(422).json({
      success: false,
      message: 'Invalid task request.',
      details: errors.array().map(({ path, msg }) => ({ field: path, message: msg }))
    });
  }
  return next();
}

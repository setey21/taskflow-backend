import { body, param, validationResult } from 'express-validator';

const positiveId = (field) => param(field).isInt({ min: 1 })
  .withMessage(`${field} must be a positive integer.`);

export const taskLabelIdRules = [positiveId('id'), positiveId('labelId')];
export const taskLabelPathRules = [positiveId('id')];
export const taskAttachmentIdRules = [positiveId('id'), positiveId('attachmentId')];
export const taskLabelRules = [
  positiveId('id'),
  body('labelId').isInt({ min: 1 }).withMessage('labelId must be a positive integer.')
];

export function validateLabelRequest(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return response.status(422).json({
      success: false,
      message: 'Invalid label request.',
      details: errors.array().map(({ path, msg }) => ({ field: path, message: msg }))
    });
  }
  return next();
}

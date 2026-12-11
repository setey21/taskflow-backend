import express from 'express';
import {
  createTask,
  deleteTask,
  getTask,
  listTasks,
  assignTask,
  updateTaskDueDate,
  updateTaskPriority,
  updateTaskStatus,
  updateTaskCompletion,
  updateTask
} from '../controllers/taskController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  createComment,
  deleteComment,
  listComments,
  updateComment
} from '../controllers/commentController.js';
import {
  commentItemPathRules,
  commentListRules,
  createCommentRules,
  updateCommentRules,
  validateCommentRequest
} from '../validators/commentValidator.js';
import {
  addTaskLabel,
  listTaskLabels,
  removeTaskLabel
} from '../controllers/labelController.js';
import {
  taskLabelIdRules,
  taskLabelPathRules,
  taskAttachmentIdRules,
  taskLabelRules,
  validateLabelRequest
} from '../validators/labelValidator.js';
import {
  deleteAttachment,
  downloadAttachment,
  listAttachments,
  uploadAttachment
} from '../controllers/attachmentController.js';
import { uploadTaskAttachment } from '../middleware/attachmentUploadMiddleware.js';
import { requireTaskAccess } from '../middleware/taskAccessMiddleware.js';
import {
  createTaskRules,
  taskAssignmentRules,
  taskCompletionRules,
  taskDueDateRules,
  taskIdRules,
  taskListRules,
  taskPriorityRules,
  taskStatusRules,
  updateTaskRules,
  validateTaskRequest
} from '../validators/taskValidator.js';

const router = express.Router();

router.use(authenticate);
router.get('/', taskListRules, validateTaskRequest, listTasks);
router.post('/', createTaskRules, validateTaskRequest, createTask);
router.get('/:id', taskIdRules, validateTaskRequest, getTask);
router.put('/:id', updateTaskRules, validateTaskRequest, updateTask);
router.patch('/:id/status', taskStatusRules, validateTaskRequest, updateTaskStatus);
router.patch('/:id/assignment', taskAssignmentRules, validateTaskRequest, assignTask);
router.patch('/:id/priority', taskPriorityRules, validateTaskRequest, updateTaskPriority);
router.patch('/:id/due-date', taskDueDateRules, validateTaskRequest, updateTaskDueDate);
router.patch(
  '/:id/completion',
  taskCompletionRules,
  validateTaskRequest,
  updateTaskCompletion
);
router.get('/:id/comments', commentListRules, validateCommentRequest, listComments);
router.post('/:id/comments', createCommentRules, validateCommentRequest, createComment);
router.put(
  '/:id/comments/:commentId',
  updateCommentRules,
  validateCommentRequest,
  updateComment
);
router.delete(
  '/:id/comments/:commentId',
  commentItemPathRules,
  validateCommentRequest,
  deleteComment
);
router.get('/:id/labels', taskLabelPathRules, validateLabelRequest, listTaskLabels);
router.post('/:id/labels', taskLabelRules, validateLabelRequest, addTaskLabel);
router.delete('/:id/labels/:labelId', taskLabelIdRules, validateLabelRequest, removeTaskLabel);
router.get('/:id/attachments', taskIdRules, validateTaskRequest, listAttachments);
router.post(
  '/:id/attachments',
  taskIdRules,
  validateTaskRequest,
  requireTaskAccess({ write: true }),
  uploadTaskAttachment,
  uploadAttachment
);
router.get(
  '/:id/attachments/:attachmentId',
  taskAttachmentIdRules,
  validateLabelRequest,
  downloadAttachment
);
router.delete(
  '/:id/attachments/:attachmentId',
  taskAttachmentIdRules,
  validateLabelRequest,
  deleteAttachment
);
router.delete('/:id', taskIdRules, validateTaskRequest, deleteTask);

export default router;

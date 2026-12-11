import express from 'express';
import {
  addMember,
  archiveProject,
  createProject,
  deleteProject,
  getProject,
  listMembers,
  listProjects,
  removeMember,
  updateMember,
  updateProject
} from '../controllers/projectController.js';
import { createProjectTask, listProjectTasks } from '../controllers/taskController.js';
import { requireProjectAccess } from '../middleware/projectAccessMiddleware.js';
import {
  addProjectMemberRules,
  createProjectRules,
  projectIdRules,
  projectListRules,
  projectMemberIdRules,
  updateProjectMemberRules,
  updateProjectRules,
  validateProjectRequest
} from '../validators/projectValidator.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  createTaskRules,
  projectTaskIdRules,
  taskListRules,
  validateTaskRequest
} from '../validators/taskValidator.js';
import {
  createLabel,
  deleteLabel,
  listProjectLabels,
  updateLabel
} from '../controllers/labelController.js';
import { createLabelRules, projectLabelIdRules, updateLabelRules } from '../validators/projectValidator.js';

const router = express.Router();
router.use(authenticate);

router.get('/', projectListRules, validateProjectRequest, listProjects);
router.post('/', createProjectRules, validateProjectRequest, createProject);
router.get('/:projectId', projectIdRules, validateProjectRequest, requireProjectAccess(), getProject);
router.put(
  '/:projectId',
  updateProjectRules,
  validateProjectRequest,
  requireProjectAccess('OWNER', 'MANAGER'),
  updateProject
);
router.patch(
  '/:projectId/archive',
  projectIdRules,
  validateProjectRequest,
  requireProjectAccess('OWNER'),
  archiveProject
);
router.delete(
  '/:projectId',
  projectIdRules,
  validateProjectRequest,
  requireProjectAccess('OWNER'),
  deleteProject
);
router.get(
  '/:projectId/members',
  projectIdRules,
  validateProjectRequest,
  requireProjectAccess(),
  listMembers
);
router.post(
  '/:projectId/members',
  addProjectMemberRules,
  validateProjectRequest,
  requireProjectAccess('OWNER', 'MANAGER'),
  addMember
);
router.patch(
  '/:projectId/members/:userId',
  updateProjectMemberRules,
  validateProjectRequest,
  requireProjectAccess('OWNER'),
  updateMember
);
router.delete(
  '/:projectId/members/:userId',
  projectMemberIdRules,
  validateProjectRequest,
  requireProjectAccess('OWNER', 'MANAGER'),
  removeMember
);
router.get(
  '/:projectId/tasks',
  projectIdRules,
  taskListRules,
  validateProjectRequest,
  validateTaskRequest,
  requireProjectAccess(),
  listProjectTasks
);
router.post(
  '/:projectId/tasks',
  projectTaskIdRules,
  createTaskRules,
  validateProjectRequest,
  validateTaskRequest,
  requireProjectAccess('OWNER', 'MANAGER', 'MEMBER'),
  createProjectTask
);
router.get(
  '/:projectId/labels',
  projectIdRules,
  validateProjectRequest,
  requireProjectAccess(),
  listProjectLabels
);
router.post(
  '/:projectId/labels',
  createLabelRules,
  validateProjectRequest,
  requireProjectAccess('OWNER', 'MANAGER'),
  createLabel
);
router.put(
  '/:projectId/labels/:labelId',
  projectLabelIdRules,
  updateLabelRules,
  validateProjectRequest,
  requireProjectAccess('OWNER', 'MANAGER'),
  updateLabel
);
router.delete(
  '/:projectId/labels/:labelId',
  projectLabelIdRules,
  validateProjectRequest,
  requireProjectAccess('OWNER', 'MANAGER'),
  deleteLabel
);

export default router;

import * as taskRepository from '../repositories/taskRepository.js';
import { getProjectRole } from '../repositories/projectRepository.js';
import { removeAttachmentFile } from '../utils/attachmentStorage.js';

export function list(options) {
  return taskRepository.listTasks(options);
}

export function listProject(options) {
  return taskRepository.listProjectTasks(options);
}

export function getById(taskId, userId) {
  return taskRepository.findTaskForUser(taskId, userId);
}

export async function create({
  userId,
  projectId = null,
  title,
  description = null,
  status = 'TODO',
  priority = 'MEDIUM',
  dueDate = null,
  position = 0
}) {
  if (projectId) {
    const access = await getProjectRole(projectId, userId);
    if (!access) {
      const error = new Error('Project not found.');
      error.statusCode = 404;
      throw error;
    }
    if (!['OWNER', 'MANAGER', 'MEMBER'].includes(access.role)) {
      const error = new Error('You do not have permission to create project tasks.');
      error.statusCode = 403;
      throw error;
    }
    if (access.status === 'ARCHIVED') {
      const error = new Error('Archived projects cannot receive new tasks.');
      error.statusCode = 409;
      throw error;
    }
  }
  return taskRepository.createTask({
    userId,
    projectId,
    title,
    description,
    status,
    priority,
    dueDate,
    position
  });
}

export function update(input) {
  return taskRepository.updateTask(input);
}

export function setStatus(input) {
  return taskRepository.updateTaskStatus(input);
}

export function assign(input) {
  return taskRepository.assignTask(input);
}

export async function remove(taskId, userId) {
  const result = await taskRepository.deleteTask({ taskId, userId });
  if (!result) return null;
  for (const storageKey of result.storageKeys) {
    await removeAttachmentFile(storageKey);
  }
  return true;
}

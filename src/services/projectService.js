import * as projectRepository from '../repositories/projectRepository.js';

export function list(userId, options) {
  return projectRepository.listAccessibleProjects(userId, options);
}

export function get(projectId, userId) {
  return projectRepository.findAccessibleProject(projectId, userId);
}

export function create({ userId, name, description, startDate, dueDate }) {
  return projectRepository.createProject({
    userId,
    name,
    description: description ?? null,
    startDate: startDate ?? null,
    dueDate: dueDate ?? null
  });
}

export function update({ projectId, userId, name, description, startDate, dueDate }) {
  return projectRepository.updateProject({
    projectId,
    userId,
    name,
    description: description ?? null,
    startDate: startDate ?? null,
    dueDate: dueDate ?? null
  });
}

export function archive(input) {
  return projectRepository.archiveProject(input);
}

export function remove(input) {
  return projectRepository.deleteProject(input);
}

export function listMembers(projectId) {
  return projectRepository.listProjectMembers(projectId);
}

export function addMember(input) {
  return projectRepository.addProjectMember(input);
}

export function updateMember(input) {
  return projectRepository.updateProjectMember(input);
}

export function removeMember(input) {
  return projectRepository.removeProjectMember(input);
}

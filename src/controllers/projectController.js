import * as projectService from '../services/projectService.js';

export async function listProjects(request, response) {
  const result = await projectService.list(request.user.id, {
    page: Number(request.query.page ?? 1),
    limit: Number(request.query.limit ?? 20),
    search: request.query.search
  });
  return response.status(200).json({
    success: true,
    data: result.projects,
    pagination: {
      page: Number(request.query.page ?? 1),
      limit: Number(request.query.limit ?? 20),
      total: result.total,
      totalPages: Math.ceil(result.total / Number(request.query.limit ?? 20))
    }
  });
}

export async function getProject(request, response) {
  const project = await projectService.get(request.params.projectId, request.user.id);
  if (!project) {
    return response.status(404).json({ success: false, message: 'Project not found.' });
  }
  return response.status(200).json({ success: true, data: project });
}

export async function createProject(request, response) {
  const project = await projectService.create({
    ...request.body,
    userId: request.user.id
  });
  return response.status(201).json({
    success: true,
    message: 'Project created successfully.',
    data: project
  });
}

export async function updateProject(request, response) {
  const project = await projectService.update({
    ...request.body,
    projectId: request.params.projectId,
    userId: request.user.id
  });
  return response.status(200).json({
    success: true,
    message: 'Project updated successfully.',
    data: project
  });
}

export async function archiveProject(request, response) {
  const project = await projectService.archive({
    projectId: request.params.projectId,
    userId: request.user.id
  });
  return response.status(200).json({
    success: true,
    message: 'Project archived successfully.',
    data: project
  });
}

export async function deleteProject(request, response) {
  const deleted = await projectService.remove({
    projectId: request.params.projectId,
    userId: request.user.id
  });
  if (!deleted) {
    return response.status(404).json({ success: false, message: 'Project not found.' });
  }
  return response.status(200).json({
    success: true,
    message: 'Project deleted successfully.'
  });
}

export async function listMembers(request, response) {
  const members = await projectService.listMembers(request.params.projectId);
  return response.status(200).json({ success: true, data: members });
}

export async function addMember(request, response) {
  const member = await projectService.addMember({
    ...request.body,
    projectId: request.params.projectId,
    actorId: request.user.id
  });
  return response.status(201).json({
    success: true,
    message: 'Project member added successfully.',
    data: member
  });
}

export async function updateMember(request, response) {
  const member = await projectService.updateMember({
    ...request.body,
    projectId: request.params.projectId,
    actorId: request.user.id,
    userId: request.params.userId
  });
  if (!member) {
    return response.status(404).json({ success: false, message: 'Project member not found.' });
  }
  return response.status(200).json({
    success: true,
    message: 'Project member updated successfully.',
    data: member
  });
}

export async function removeMember(request, response) {
  const removed = await projectService.removeMember({
    projectId: request.params.projectId,
    actorId: request.user.id,
    userId: request.params.userId
  });
  if (!removed) {
    return response.status(404).json({ success: false, message: 'Project member not found.' });
  }
  return response.status(200).json({
    success: true,
    message: 'Project member removed successfully.'
  });
}

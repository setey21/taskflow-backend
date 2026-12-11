import * as labelService from '../services/labelService.js';

export async function listProjectLabels(request, response) {
  const labels = await labelService.listProjectLabels(request.params.projectId, request.user.id);
  return response.status(200).json({ success: true, data: labels });
}

export async function createLabel(request, response) {
  const label = await labelService.createProjectLabel({
    projectId: request.params.projectId,
    userId: request.user.id,
    name: request.body.name,
    color: request.body.color
  });
  return response.status(201).json({
    success: true,
    message: 'Label created successfully.',
    data: label
  });
}

export async function updateLabel(request, response) {
  const label = await labelService.updateProjectLabel({
    projectId: request.params.projectId,
    userId: request.user.id,
    labelId: request.params.labelId,
    name: request.body.name,
    color: request.body.color
  });
  if (!label) {
    return response.status(404).json({ success: false, message: 'Label not found.' });
  }
  return response.status(200).json({
    success: true,
    message: 'Label updated successfully.',
    data: label
  });
}

export async function deleteLabel(request, response) {
  const deleted = await labelService.deleteProjectLabel({
    projectId: request.params.projectId,
    userId: request.user.id,
    labelId: request.params.labelId
  });
  if (!deleted) {
    return response.status(404).json({ success: false, message: 'Label not found.' });
  }
  return response.status(200).json({ success: true, message: 'Label deleted successfully.' });
}

export async function listTaskLabels(request, response) {
  const labels = await labelService.listTaskLabels({
    taskId: request.params.id,
    userId: request.user.id
  });
  if (!labels) {
    return response.status(404).json({ success: false, message: 'Task not found.' });
  }
  return response.status(200).json({ success: true, data: labels });
}

export async function addTaskLabel(request, response) {
  const labels = await labelService.addTaskLabel({
    taskId: request.params.id,
    userId: request.user.id,
    labelId: request.body.labelId
  });
  if (!labels) {
    return response.status(404).json({ success: false, message: 'Task not found.' });
  }
  return response.status(200).json({
    success: true,
    message: 'Label added to task.',
    data: labels
  });
}

export async function removeTaskLabel(request, response) {
  const result = await labelService.removeTaskLabel({
    taskId: request.params.id,
    userId: request.user.id,
    labelId: request.params.labelId
  });
  if (!result) {
    return response.status(404).json({ success: false, message: 'Task not found.' });
  }
  return response.status(200).json({ success: true, message: 'Label removed from task.' });
}

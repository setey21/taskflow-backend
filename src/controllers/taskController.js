import * as taskService from '../services/taskService.js';

function notFound(response) {
  return response.status(404).json({ success: false, message: 'Task not found.' });
}

function listOptions(request) {
  const { page = 1, limit = 20, search } = request.query;
  return {
    userId: request.user.id,
    page: Number(page),
    limit: Number(limit),
    search,
    filters: {
      status: request.query.status,
      priority: request.query.priority,
      projectId: request.query.projectId,
      assignedTo: request.query.assignedTo,
      completed: request.query.completed,
      dueBefore: request.query.dueBefore,
      dueAfter: request.query.dueAfter,
      sortBy: request.query.sortBy,
      order: request.query.order
    }
  };
}

function sendList(response, result, page, limit) {
  return response.status(200).json({
    success: true,
    data: result.tasks,
    pagination: {
      page,
      limit,
      total: result.total,
      totalPages: Math.ceil(result.total / limit)
    }
  });
}

export async function listTasks(request, response) {
  const options = listOptions(request);
  const result = await taskService.list(options);
  return sendList(response, result, options.page, options.limit);
}

export async function listProjectTasks(request, response) {
  const options = listOptions(request);
  const result = await taskService.listProject({
    ...options,
    projectId: request.params.projectId
  });
  return sendList(response, result, options.page, options.limit);
}

export async function getTask(request, response) {
  const task = await taskService.getById(request.params.id, request.user.id);
  if (!task) return notFound(response);
  return response.status(200).json({ success: true, data: task });
}

export async function createTask(request, response) {
  const task = await taskService.create({
    ...request.body,
    userId: request.user.id
  });
  return response.status(201).json({
    success: true,
    message: 'Task created successfully.',
    data: task
  });
}

export async function createProjectTask(request, response) {
  const task = await taskService.create({
    ...request.body,
    userId: request.user.id,
    projectId: request.params.projectId
  });
  return response.status(201).json({
    success: true,
    message: 'Task created successfully.',
    data: task
  });
}

export async function updateTask(request, response) {
  const task = await taskService.update({
    taskId: request.params.id,
    userId: request.user.id,
    input: request.body
  });
  if (!task) return notFound(response);
  return response.status(200).json({
    success: true,
    message: 'Task updated successfully.',
    data: task
  });
}

export async function updateTaskStatus(request, response) {
  const task = await taskService.setStatus({
    taskId: request.params.id,
    userId: request.user.id,
    status: request.body.status
  });
  if (!task) return notFound(response);
  return response.status(200).json({
    success: true,
    message: 'Task status updated successfully.',
    data: task
  });
}

export async function updateTaskCompletion(request, response) {
  const task = await taskService.setStatus({
    taskId: request.params.id,
    userId: request.user.id,
    status: request.body.completed ? 'DONE' : 'TODO'
  });
  if (!task) return notFound(response);
  return response.status(200).json({
    success: true,
    message: 'Task completion updated successfully.',
    data: task
  });
}

export async function updateTaskPriority(request, response) {
  const task = await taskService.update({
    taskId: request.params.id,
    userId: request.user.id,
    input: { priority: request.body.priority }
  });
  if (!task) return notFound(response);
  return response.status(200).json({
    success: true,
    message: 'Task priority updated successfully.',
    data: task
  });
}

export async function updateTaskDueDate(request, response) {
  const task = await taskService.update({
    taskId: request.params.id,
    userId: request.user.id,
    input: { dueDate: request.body.dueDate }
  });
  if (!task) return notFound(response);
  return response.status(200).json({
    success: true,
    message: 'Task due date updated successfully.',
    data: task
  });
}

export async function assignTask(request, response) {
  const task = await taskService.assign({
    taskId: request.params.id,
    userId: request.user.id,
    assignedTo: request.body.assignedTo
  });
  if (!task) return notFound(response);
  return response.status(200).json({
    success: true,
    message: 'Task assigned successfully.',
    data: task
  });
}

export async function deleteTask(request, response) {
  const result = await taskService.remove(request.params.id, request.user.id);
  if (!result) return notFound(response);
  return response.status(200).json({
    success: true,
    message: 'Task deleted successfully.'
  });
}

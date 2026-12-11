import * as userService from '../services/userService.js';

function respondError(response, status, message) {
  return response.status(status).json({
    success: false,
    message
  });
}

export async function createUser(request, response) {
  const user = await userService.create(request.body);

  return response.status(201).json({
    success: true,
    message: 'User created successfully.',
    data: user
  });
}

export async function listUsers(request, response) {
  const { page = 1, limit = 20, search } = request.query;
  const result = await userService.list({
    page: Number(page),
    limit: Number(limit),
    search
  });

  return response.status(200).json({
    success: true,
    data: result.users,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total: result.total,
      totalPages: Math.ceil(result.total / Number(limit))
    }
  });
}

export async function getUser(request, response) {
  const user = await userService.getById(request.params.id);

  if (!user) {
    return respondError(response, 404, 'User not found.');
  }

  return response.status(200).json({
    success: true,
    data: user
  });
}

export async function updateUser(request, response) {
  const user = await userService.updateProfile(request.params.id, request.body);

  if (!user) {
    return respondError(response, 404, 'User not found.');
  }

  return response.status(200).json({
    success: true,
    message: 'User updated successfully.',
    data: user
  });
}

export async function deactivateUser(request, response) {
  if (String(request.params.id) === String(request.user.id)) {
    return respondError(response, 400, 'You cannot deactivate your own account.');
  }

  const user = await userService.setStatus(request.params.id, false);

  if (!user) {
    return respondError(response, 404, 'User not found.');
  }

  return response.status(200).json({
    success: true,
    message: 'User deactivated successfully.',
    data: user
  });
}

export async function updateUserRole(request, response) {
  if (
    String(request.params.id) === String(request.user.id) &&
    request.body.role !== 'ADMIN'
  ) {
    return respondError(response, 400, 'You cannot remove your own administrator role.');
  }

  const user = await userService.setRole(request.params.id, request.body.role);

  if (!user) {
    return respondError(response, 404, 'User not found.');
  }

  return response.status(200).json({
    success: true,
    message: 'User role updated successfully.',
    data: user
  });
}

export async function updateUserStatus(request, response) {
  if (
    String(request.params.id) === String(request.user.id) &&
    !request.body.isActive
  ) {
    return respondError(response, 400, 'You cannot deactivate your own account.');
  }

  const user = await userService.setStatus(
    request.params.id,
    request.body.isActive
  );

  if (!user) {
    return respondError(response, 404, 'User not found.');
  }

  return response.status(200).json({
    success: true,
    message: 'User status updated successfully.',
    data: user
  });
}

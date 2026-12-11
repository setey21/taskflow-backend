import { getTaskRole } from '../repositories/taskRepository.js';

export function requireTaskAccess({ write = false } = {}) {
  return async function taskAccess(request, response, next) {
    try {
      const access = await getTaskRole(request.params.id, request.user.id);
      if (!access) {
        return response.status(404).json({ success: false, message: 'Task not found.' });
      }
      if (write && access.role === 'VIEWER') {
        return response.status(403).json({
          success: false,
          message: 'You do not have permission to change this task.'
        });
      }
      request.taskAccess = access;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

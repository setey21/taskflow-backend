import { getProjectRole } from '../repositories/projectRepository.js';

export function requireProjectAccess(...allowedRoles) {
  return async function projectAccess(request, response, next) {
    try {
      const projectId = request.params.projectId ?? request.params.id;
      const access = await getProjectRole(projectId, request.user.id);

      if (!access) {
        return response.status(404).json({
          success: false,
          message: 'Project not found.'
        });
      }
      if (allowedRoles.length && !allowedRoles.includes(access.role)) {
        return response.status(403).json({
          success: false,
          message: 'You do not have permission to perform this project action.'
        });
      }
      request.projectAccess = access;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

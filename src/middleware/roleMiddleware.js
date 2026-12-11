export function requireRole(...allowedRoles) {
  const normalizedRoles = new Set(
    allowedRoles.map((role) => String(role).toUpperCase())
  );

  return function authorizeRole(request, response, next) {
    const role = String(request.user?.role ?? '').toUpperCase();

    if (!normalizedRoles.has(role)) {
      return response.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action.'
      });
    }

    return next();
  };
}

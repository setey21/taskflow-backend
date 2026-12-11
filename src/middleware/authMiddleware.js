import jwt from 'jsonwebtoken';
import { findPublicUserById } from '../repositories/userRepository.js';
import { verifyAccessToken } from '../utils/generateToken.js';

function sendUnauthorized(response) {
  return response.status(401).json({
    success: false,
    message: 'Authentication required. Provide a valid Bearer token.',
    error: 'Authentication required. Provide a valid Bearer token.'
  });
}

export async function authenticate(request, response, next) {
  const authorization = request.get('authorization') ?? '';
  const [scheme, token, extra] = authorization.trim().split(/\s+/);

  if (scheme?.toLowerCase() !== 'bearer' || !token || extra) {
    return sendUnauthorized(response);
  }

  try {
    const payload = verifyAccessToken(token);

    if (
      typeof payload === 'string' ||
      typeof payload.sub !== 'string' ||
      !/^\d+$/.test(payload.sub)
    ) {
      return sendUnauthorized(response);
    }

    const user = await findPublicUserById(payload.sub);

    if (!user || !user.isActive) {
      return sendUnauthorized(response);
    }

    request.user = user;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return sendUnauthorized(response);
    }

    return next(error);
  }
}

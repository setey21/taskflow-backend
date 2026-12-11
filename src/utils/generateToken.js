import jwt from 'jsonwebtoken';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be set to a secret of at least 32 bytes.');
  }

  return secret;
}

export function signAccessToken(userId) {
  return jwt.sign(
    { sub: String(userId) },
    getJwtSecret(),
    { expiresIn: '1h' }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, getJwtSecret());
}

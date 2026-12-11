import bcrypt from 'bcrypt';
import { createUser, findUserForLogin } from '../repositories/userRepository.js';
import { signAccessToken } from '../utils/generateToken.js';

const SALT_ROUNDS = 12;

export async function registerUser({ fullName, email, password }) {
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  return createUser({
    fullName: fullName.trim(),
    email: email.trim().toLowerCase(),
    passwordHash
  });
}

export async function loginUser({ email, password }) {
  const user = await findUserForLogin(email.trim().toLowerCase());

  if (!user || !user.isActive) {
    return null;
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);

  if (!passwordMatches) {
    return null;
  }

  const { passwordHash, ...safeUser } = user;

  return {
    token: signAccessToken(user.id),
    user: safeUser
  };
}

import 'dotenv/config';
import bcrypt from 'bcrypt';
import { pool } from '../src/config/database.js';
import { createUser, findUserForLogin } from '../src/repositories/userRepository.js';

async function bootstrapAdmin() {
  const { ADMIN_BOOTSTRAP_CONFIRM, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_FULL_NAME } = process.env;

  if (ADMIN_BOOTSTRAP_CONFIRM !== 'YES') {
    throw new Error('Set ADMIN_BOOTSTRAP_CONFIRM=YES to run the one-time admin bootstrap.');
  }

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !ADMIN_FULL_NAME) {
    throw new Error('ADMIN_EMAIL, ADMIN_PASSWORD, and ADMIN_FULL_NAME are required.');
  }

  const normalizedEmail = ADMIN_EMAIL.trim().toLowerCase();
  const fullName = ADMIN_FULL_NAME.trim();
  if (
    normalizedEmail.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    throw new Error('ADMIN_EMAIL must be a valid email address of at most 255 characters.');
  }
  if (fullName.length < 2 || fullName.length > 100) {
    throw new Error('ADMIN_FULL_NAME must be between 2 and 100 characters.');
  }

  if (Buffer.byteLength(ADMIN_PASSWORD, 'utf8') < 8 ||
      Buffer.byteLength(ADMIN_PASSWORD, 'utf8') > 72) {
    throw new Error('ADMIN_PASSWORD must be between 8 and 72 bytes.');
  }

  const existingUser = await findUserForLogin(normalizedEmail);

  if (existingUser) {
    if (String(existingUser.role).toUpperCase() === 'ADMIN') {
      console.log('The configured administrator account already exists.');
      return;
    }

    throw new Error('ADMIN_EMAIL is already used by a non-admin account; no role was changed.');
  }

  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  await createUser({
    fullName,
    email: normalizedEmail,
    passwordHash,
    role: 'ADMIN'
  });

  console.log('Administrator account created. Remove the bootstrap variables from the environment.');
}

try {
  await bootstrapAdmin();
} catch (error) {
  console.error(error.message || 'Administrator bootstrap failed.');
  process.exitCode = 1;
} finally {
  await pool.end();
}

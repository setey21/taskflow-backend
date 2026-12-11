import { registerUser } from './authService.js';
import {
  findPublicUserById,
  listUsers,
  updateUserProfile,
  updateUserRole,
  updateUserStatus
} from '../repositories/userRepository.js';

export function create(user) {
  return registerUser({
    fullName: user.fullName,
    email: user.email,
    password: user.password
  });
}

export function list(options) {
  return listUsers(options);
}

export function getById(id) {
  return findPublicUserById(id);
}

export function updateProfile(id, user) {
  return updateUserProfile({
    id,
    fullName: user.fullName.trim(),
    email: user.email.trim().toLowerCase()
  });
}

export function setRole(id, role) {
  return updateUserRole(id, role);
}

export function setStatus(id, isActive) {
  return updateUserStatus(id, isActive);
}

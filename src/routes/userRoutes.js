import express from 'express';
import {
  createUser,
  deactivateUser,
  getUser,
  listUsers,
  updateUser,
  updateUserRole,
  updateUserStatus
} from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/roleMiddleware.js';
import {
  createUserRules,
  updateUserRules,
  userIdRules,
  userListRules,
  userRoleRules,
  userStatusRules,
  validateUserRequest
} from '../validators/userValidator.js';

const router = express.Router();

router.use(authenticate, requireRole('ADMIN'));
router.get('/', userListRules, validateUserRequest, listUsers);
router.post('/', createUserRules, validateUserRequest, createUser);
router.get('/:id', userIdRules, validateUserRequest, getUser);
router.put('/:id', updateUserRules, validateUserRequest, updateUser);
router.delete('/:id', userIdRules, validateUserRequest, deactivateUser);
router.patch('/:id/role', userRoleRules, validateUserRequest, updateUserRole);
router.patch('/:id/status', userStatusRules, validateUserRequest, updateUserStatus);

export default router;

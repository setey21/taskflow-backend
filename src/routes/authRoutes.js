import express from 'express';
import { getCurrentUser, login, register } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  loginRules,
  registrationRules,
  validateLogin,
  validateRegistration
} from '../validators/authValidator.js';

const router = express.Router();

router.post('/register', registrationRules, validateRegistration, register);
router.post('/login', loginRules, validateLogin, login);
router.get('/me', authenticate, getCurrentUser);

export default router;

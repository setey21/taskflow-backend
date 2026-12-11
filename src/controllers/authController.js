import { loginUser, registerUser } from '../services/authService.js';

export async function register(request, response) {
  const user = await registerUser(request.body);

  return response.status(201).json({
    message: 'User registered successfully.',
    user
  });
}

export async function login(request, response) {
  const result = await loginUser(request.body);

  if (!result) {
    return response.status(401).json({
      error: 'Invalid email or password.'
    });
  }

  return response.status(200).json({
    message: 'Login successful.',
    ...result
  });
}

export function getCurrentUser(request, response) {
  return response.status(200).json({
    user: request.user
  });
}

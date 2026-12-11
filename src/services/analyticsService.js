import * as analyticsRepository from '../repositories/analyticsRepository.js';

export function dashboard(userId) {
  return analyticsRepository.getDashboard(userId);
}

export function activity(userId, options) {
  return analyticsRepository.listVisibleActivity(userId, options);
}

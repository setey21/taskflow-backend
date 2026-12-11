import * as notificationRepository from '../repositories/notificationRepository.js';

export const list = (userId, options) => notificationRepository.listNotifications(userId, options);
export const markRead = (input) => notificationRepository.markNotificationRead(input);
export const markAllRead = (userId) => notificationRepository.markAllNotificationsRead(userId);

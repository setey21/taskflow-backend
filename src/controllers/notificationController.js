import * as notificationService from '../services/notificationService.js';

export async function listNotifications(request, response) {
  const page = Number(request.query.page ?? 1);
  const limit = Number(request.query.limit ?? 20);
  const result = await notificationService.list(request.user.id, {
    page,
    limit,
    unreadOnly: request.query.unreadOnly === 'true'
  });
  return response.status(200).json({
    success: true,
    data: result.notifications,
    pagination: {
      page,
      limit,
      total: result.total,
      totalPages: Math.ceil(result.total / limit)
    }
  });
}

export async function markNotificationRead(request, response) {
  const notification = await notificationService.markRead({
    notificationId: request.params.id,
    userId: request.user.id
  });
  if (!notification) {
    return response.status(404).json({ success: false, message: 'Notification not found.' });
  }
  return response.status(200).json({
    success: true,
    message: 'Notification marked as read.',
    data: notification
  });
}

export async function markAllNotificationsRead(request, response) {
  const updated = await notificationService.markAllRead(request.user.id);
  return response.status(200).json({
    success: true,
    message: 'Notifications marked as read.',
    data: { updated }
  });
}

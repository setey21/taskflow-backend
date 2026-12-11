import { pool } from '../config/database.js';

export async function listNotifications(userId, { page, limit, unreadOnly }) {
  const conditions = ['user_id = $1'];
  const values = [userId];
  if (unreadOnly) conditions.push('is_read = FALSE');
  const where = conditions.join(' AND ');
  const count = await pool.query(
    `SELECT COUNT(*)::int AS total FROM public.notifications WHERE ${where}`,
    values
  );
  values.push(limit, (page - 1) * limit);
  const { rows } = await pool.query(
    `SELECT id, title, message, type, is_read AS "isRead",
            created_at AS "createdAt", read_at AS "readAt"
     FROM public.notifications WHERE ${where}
     ORDER BY created_at DESC, id DESC
     LIMIT $2 OFFSET $3`,
    values
  );
  return { notifications: rows, total: count.rows[0].total };
}

export async function markNotificationRead({ notificationId, userId }) {
  const { rows } = await pool.query(
    `UPDATE public.notifications
     SET is_read = TRUE, read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
     WHERE id = $1 AND user_id = $2
     RETURNING id, title, message, type, is_read AS "isRead",
               created_at AS "createdAt", read_at AS "readAt"`,
    [notificationId, userId]
  );
  return rows[0] ?? null;
}

export async function markAllNotificationsRead(userId) {
  const { rowCount } = await pool.query(
    `UPDATE public.notifications
     SET is_read = TRUE, read_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return rowCount;
}

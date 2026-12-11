export async function recordActivity(client, {
  userId,
  entityType,
  entityId,
  action,
  oldValues = null,
  newValues = null
}) {
  await client.query(
    `INSERT INTO public.activity_logs
       (user_id, entity_type, entity_id, action, old_values, new_values)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [userId, entityType, entityId, action, oldValues, newValues]
  );
}

export async function createNotification(client, {
  userId,
  title,
  message,
  type
}) {
  const { rows } = await client.query(
    `INSERT INTO public.notifications (user_id, title, message, type)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id AS "userId", title, message, type,
               is_read AS "isRead", created_at AS "createdAt",
               read_at AS "readAt"`,
    [userId, title, message, type]
  );

  return rows[0];
}

import { pool } from '../config/database.js';
import { recordActivity } from './eventRepository.js';
import { withTransaction } from '../utils/withTransaction.js';
import { getTaskRole } from './taskRepository.js';

export async function listTaskComments(taskId, userId, { page, limit }) {
  const access = await getTaskRole(taskId, userId);
  if (!access) return null;
  const count = await pool.query(
    'SELECT COUNT(*)::int AS total FROM public.task_comments WHERE task_id = $1',
    [taskId]
  );
  const { rows } = await pool.query(
    `SELECT c.id, c.task_id AS "taskId", c.user_id AS "userId",
            u.full_name AS "authorName", c.content,
            c.created_at AS "createdAt", c.updated_at AS "updatedAt"
     FROM public.task_comments c
     LEFT JOIN public.users u ON u.id = c.user_id
     WHERE c.task_id = $1
     ORDER BY c.created_at ASC, c.id ASC
     LIMIT $2 OFFSET $3`,
    [taskId, limit, (page - 1) * limit]
  );
  return { comments: rows, total: count.rows[0].total };
}

export async function createTaskComment({ taskId, userId, content }) {
  return withTransaction(async (client) => {
    const access = await getTaskRole(taskId, userId, client);
    if (!access) return null;
    if (access.task.project_status === 'ARCHIVED') {
      const error = new Error('Archived project tasks are read-only.');
      error.statusCode = 409;
      throw error;
    }
    if (access.role === 'VIEWER') {
      const error = new Error('Viewers cannot comment on tasks.');
      error.statusCode = 403;
      throw error;
    }
    const { rows } = await client.query(
      `INSERT INTO public.task_comments (task_id, user_id, content)
       VALUES ($1, $2, $3)
       RETURNING id, task_id AS "taskId", user_id AS "userId", content,
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [taskId, userId, content]
    );
    await recordActivity(client, {
      userId,
      entityType: 'TASK',
      entityId: taskId,
      action: 'TASK_COMMENT_CREATED',
      newValues: { commentId: rows[0].id }
    });
    return rows[0];
  });
}

export async function updateTaskComment({ taskId, commentId, userId, content }) {
  return withTransaction(async (client) => {
    const access = await getTaskRole(taskId, userId, client);
    if (!access) return null;
    if (access.task.project_status === 'ARCHIVED') {
      const error = new Error('Archived project tasks are read-only.');
      error.statusCode = 409;
      throw error;
    }
    const comment = await client.query(
      'SELECT user_id, content FROM public.task_comments WHERE id = $1 AND task_id = $2 FOR UPDATE',
      [commentId, taskId]
    );
    if (!comment.rows[0]) return null;
    if (
      String(comment.rows[0].user_id) !== String(userId) &&
      !['OWNER', 'MANAGER'].includes(access.role)
    ) {
      const error = new Error('You cannot edit this comment.');
      error.statusCode = 403;
      throw error;
    }
    const { rows } = await client.query(
      `UPDATE public.task_comments
       SET content = $3, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND task_id = $2
       RETURNING id, task_id AS "taskId", user_id AS "userId", content,
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [commentId, taskId, content]
    );
    return rows[0];
  });
}

export async function deleteTaskComment({ taskId, commentId, userId }) {
  return withTransaction(async (client) => {
    const access = await getTaskRole(taskId, userId, client);
    if (!access) return false;
    const comment = await client.query(
      'SELECT user_id FROM public.task_comments WHERE id = $1 AND task_id = $2 FOR UPDATE',
      [commentId, taskId]
    );
    if (!comment.rows[0]) return false;
    if (
      String(comment.rows[0].user_id) !== String(userId) &&
      !['OWNER', 'MANAGER'].includes(access.role)
    ) {
      const error = new Error('You cannot delete this comment.');
      error.statusCode = 403;
      throw error;
    }
    await client.query('DELETE FROM public.task_comments WHERE id = $1', [commentId]);
    return true;
  });
}

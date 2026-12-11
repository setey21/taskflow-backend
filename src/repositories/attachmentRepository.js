import { pool } from '../config/database.js';
import { recordActivity } from './eventRepository.js';
import { withTransaction } from '../utils/withTransaction.js';
import { getTaskRole } from './taskRepository.js';

export async function addTaskAttachment({
  taskId,
  userId,
  originalFilename,
  storageKey,
  mimeType,
  fileSize
}) {
  return withTransaction(async (client) => {
    const access = await getTaskRole(taskId, userId, client);
    if (!access) return null;
    if (access.role === 'VIEWER' || access.task.project_status === 'ARCHIVED') {
      const error = new Error('You cannot add attachments to this task.');
      error.statusCode = access.role === 'VIEWER' ? 403 : 409;
      throw error;
    }
    const { rows } = await client.query(
      `INSERT INTO public.task_attachments
         (task_id, uploaded_by, original_filename, storage_key, mime_type, file_size)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, task_id AS "taskId", uploaded_by AS "uploadedBy",
                 original_filename AS "originalFilename", mime_type AS "mimeType",
                 file_size AS "fileSize", created_at AS "createdAt"`,
      [taskId, userId, originalFilename, storageKey, mimeType, fileSize]
    );
    await recordActivity(client, {
      userId,
      entityType: 'TASK',
      entityId: taskId,
      action: 'TASK_ATTACHMENT_ADDED',
      newValues: { attachmentId: rows[0].id, filename: originalFilename }
    });
    return rows[0];
  });
}

export async function listTaskAttachments({ taskId, userId }) {
  const access = await getTaskRole(taskId, userId);
  if (!access) return null;
  const { rows } = await pool.query(
    `SELECT id, task_id AS "taskId", uploaded_by AS "uploadedBy",
            original_filename AS "originalFilename", mime_type AS "mimeType",
            file_size AS "fileSize", created_at AS "createdAt"
     FROM public.task_attachments WHERE task_id = $1
     ORDER BY created_at DESC, id DESC`,
    [taskId]
  );
  return rows;
}

export async function findTaskAttachment({ taskId, attachmentId, userId }) {
  const access = await getTaskRole(taskId, userId);
  if (!access) return null;
  const { rows } = await pool.query(
    `SELECT id, task_id AS "taskId", uploaded_by AS "uploadedBy",
            original_filename AS "originalFilename", storage_key AS "storageKey",
            mime_type AS "mimeType", file_size AS "fileSize"
     FROM public.task_attachments WHERE task_id = $1 AND id = $2`,
    [taskId, attachmentId]
  );
  return rows[0] ?? null;
}

export async function deleteTaskAttachment({ taskId, attachmentId, userId }) {
  return withTransaction(async (client) => {
    const access = await getTaskRole(taskId, userId, client);
    if (!access) return null;
    const { rows } = await client.query(
      `SELECT id, uploaded_by, storage_key
       FROM public.task_attachments WHERE task_id = $1 AND id = $2 FOR UPDATE`,
      [taskId, attachmentId]
    );
    const attachment = rows[0];
    if (!attachment) return null;
    if (
      String(attachment.uploaded_by) !== String(userId) &&
      !['OWNER', 'MANAGER'].includes(access.role)
    ) {
      const error = new Error('You cannot delete this attachment.');
      error.statusCode = 403;
      throw error;
    }
    await client.query('DELETE FROM public.task_attachments WHERE id = $1', [attachmentId]);
    return attachment.storage_key;
  });
}

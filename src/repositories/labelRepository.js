import { pool } from '../config/database.js';
import { withTransaction } from '../utils/withTransaction.js';
import { getTaskRole } from './taskRepository.js';
import { getProjectRole } from './projectRepository.js';

export async function listProjectLabels(projectId, userId) {
  const access = await getProjectRole(projectId, userId);
  if (!access) return null;
  const { rows } = await pool.query(
    `SELECT id, project_id AS "projectId", name, color, created_at AS "createdAt"
     FROM public.labels WHERE project_id = $1 ORDER BY lower(name), id`,
    [projectId]
  );
  return rows;
}

export async function createProjectLabel({ projectId, userId, name, color }) {
  const access = await getProjectRole(projectId, userId);
  assertCanManageProjectLabels(access);
  const { rows } = await pool.query(
    `INSERT INTO public.labels (project_id, name, color)
     VALUES ($1, $2, $3)
     RETURNING id, project_id AS "projectId", name, color, created_at AS "createdAt"`,
    [projectId, name, color ?? '#6B7280']
  );
  return rows[0];
}

export async function updateProjectLabel({ projectId, userId, labelId, name, color }) {
  const access = await getProjectRole(projectId, userId);
  assertCanManageProjectLabels(access);
  const { rows } = await pool.query(
    `UPDATE public.labels SET name = $3, color = COALESCE($4, color)
     WHERE id = $1 AND project_id = $2
     RETURNING id, project_id AS "projectId", name, color, created_at AS "createdAt"`,
    [labelId, projectId, name, color ?? null]
  );
  return rows[0] ?? null;
}

export async function deleteProjectLabel({ projectId, userId, labelId }) {
  const access = await getProjectRole(projectId, userId);
  assertCanManageProjectLabels(access);
  const { rowCount } = await pool.query(
    'DELETE FROM public.labels WHERE id = $1 AND project_id = $2',
    [labelId, projectId]
  );
  return rowCount > 0;
}

export async function listTaskLabels({ taskId, userId }) {
  const access = await getTaskRole(taskId, userId);
  if (!access) return null;
  const { rows } = await pool.query(
    `SELECT l.id, l.project_id AS "projectId", l.name, l.color
     FROM public.task_labels tl
     JOIN public.labels l ON l.id = tl.label_id
     WHERE tl.task_id = $1 ORDER BY lower(l.name), l.id`,
    [taskId]
  );
  return rows;
}

export async function addTaskLabel({ taskId, userId, labelId }) {
  return withTransaction(async (client) => {
    const access = await getTaskRole(taskId, userId, client);
    if (!access) return null;
    if (!access.task.project_id || access.role === 'VIEWER') {
      const error = new Error('You cannot add labels to this task.');
      error.statusCode = 403;
      throw error;
    }
    if (access.task.project_status === 'ARCHIVED') {
      const error = new Error('Archived project tasks are read-only.');
      error.statusCode = 409;
      throw error;
    }
    const label = await client.query(
      'SELECT id FROM public.labels WHERE id = $1 AND project_id = $2',
      [labelId, access.task.project_id]
    );
    if (!label.rows[0]) {
      const error = new Error('Label does not belong to this task project.');
      error.statusCode = 422;
      throw error;
    }
    await client.query(
      `INSERT INTO public.task_labels (task_id, label_id)
       VALUES ($1, $2) ON CONFLICT (task_id, label_id) DO NOTHING`,
      [taskId, labelId]
    );
    const { rows } = await client.query(
      `SELECT l.id, l.project_id AS "projectId", l.name, l.color
       FROM public.task_labels tl
       JOIN public.labels l ON l.id = tl.label_id
       WHERE tl.task_id = $1 ORDER BY lower(l.name), l.id`,
      [taskId]
    );
    return rows;
  });
}

export async function removeTaskLabel({ taskId, userId, labelId }) {
  return withTransaction(async (client) => {
    const access = await getTaskRole(taskId, userId, client);
    if (!access) return null;
    if (access.role === 'VIEWER' || access.task.project_status === 'ARCHIVED') {
      const error = new Error('Viewers cannot remove task labels.');
      error.statusCode = access.task.project_status === 'ARCHIVED' ? 409 : 403;
      throw error;
    }

    await client.query(
      'DELETE FROM public.task_labels WHERE task_id = $1 AND label_id = $2',
      [taskId, labelId]
    );
    return true;
  });
}

function assertCanManageProjectLabels(access) {
  if (!access || !['OWNER', 'MANAGER'].includes(access.role)) {
    const error = new Error('You do not have permission to manage project labels.');
    error.statusCode = access ? 403 : 404;
    throw error;
  }
  if (access.status === 'ARCHIVED') {
    const error = new Error('Archived projects cannot change labels.');
    error.statusCode = 409;
    throw error;
  }
}

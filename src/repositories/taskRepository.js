import { pool } from '../config/database.js';
import { createNotification, recordActivity } from './eventRepository.js';
import { withTransaction } from '../utils/withTransaction.js';

const sortableColumns = {
  createdAt: 't.created_at',
  updatedAt: 't.updated_at',
  dueDate: 't.due_date',
  title: 't.title',
  priority: 't.priority',
  status: 't.status',
  position: 't.position'
};

const taskColumns = `t.id, t.title, t.description, t.completed, t.status, t.priority,
  t.project_id AS "projectId", t.created_by AS "createdBy",
  t.assigned_to AS "assignedTo", t.due_date AS "dueDate", t.position,
  t.completed_at AS "completedAt", t.created_at AS "createdAt",
  t.updated_at AS "updatedAt"`;

export async function listTasks({ userId, page, limit, search, filters = {} }) {
  const values = [userId];
  const conditions = [
    `((t.project_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.projects p
       LEFT JOIN public.project_members pm
         ON pm.project_id = p.id AND pm.user_id = $1
       WHERE p.id = t.project_id AND (p.owner_id = $1 OR pm.user_id = $1)
     )) OR (t.project_id IS NULL AND (t.created_by = $1 OR t.assigned_to = $1)))`
  ];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(t.title ILIKE $${values.length} OR t.description ILIKE $${values.length})`);
  }
  for (const [field, column] of [
    ['projectId', 't.project_id'],
    ['status', 't.status'],
    ['priority', 't.priority'],
    ['assignedTo', 't.assigned_to']
  ]) {
    if (filters[field] !== undefined) {
      values.push(filters[field]);
      conditions.push(`${column} = $${values.length}`);
    }
  }
  if (filters.completed !== undefined) {
    values.push(filters.completed);
    conditions.push(`t.completed = $${values.length}`);
  }
  if (filters.dueBefore) {
    values.push(filters.dueBefore);
    conditions.push(`t.due_date <= $${values.length}`);
  }
  if (filters.dueAfter) {
    values.push(filters.dueAfter);
    conditions.push(`t.due_date >= $${values.length}`);
  }

  const where = conditions.join(' AND ');
  const count = await pool.query(
    `SELECT COUNT(*)::int AS total FROM public.tasks t WHERE ${where}`,
    values
  );
  values.push(limit, (page - 1) * limit);
  const limitIndex = values.length - 1;
  const offsetIndex = values.length;
  const sortBy = sortableColumns[filters.sortBy] ?? sortableColumns.createdAt;
  const direction = filters.order === 'asc' ? 'ASC' : 'DESC';
  const { rows } = await pool.query(
    `SELECT ${taskColumns}
     FROM public.tasks t
     WHERE ${where}
     ORDER BY ${sortBy} ${direction} NULLS LAST, t.id DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    values
  );

  return { tasks: rows, total: count.rows[0].total };
}

export async function listProjectTasks({ projectId, userId, page, limit, search, filters }) {
  const result = await listTasks({
    userId,
    page,
    limit,
    search,
    filters: { ...filters, projectId }
  });
  return result;
}

export async function findTaskForUser(taskId, userId) {
  const { rows } = await pool.query(
    `SELECT ${taskColumns}
     FROM public.tasks t
     LEFT JOIN public.project_members pm
       ON pm.project_id = t.project_id AND pm.user_id = $2
     LEFT JOIN public.projects p ON p.id = t.project_id
     WHERE t.id = $1 AND (
       (t.project_id IS NOT NULL AND (pm.user_id = $2 OR p.owner_id = $2))
       OR (t.project_id IS NULL AND (t.created_by = $2 OR t.assigned_to = $2))
     )
     LIMIT 1`,
    [taskId, userId]
  );
  return rows[0] ?? null;
}

export async function createTask({
  userId,
  projectId = null,
  title,
  description = null,
  status = 'TODO',
  priority = 'MEDIUM',
  dueDate = null,
  position = 0
}) {
  return withTransaction(async (client) => {
    if (projectId !== null) {
      const { rows: accessRows } = await client.query(
        `SELECT p.status,
                CASE WHEN p.owner_id = $2 THEN 'OWNER' ELSE pm.member_role END AS role
         FROM public.projects p
         LEFT JOIN public.project_members pm
           ON pm.project_id = p.id AND pm.user_id = $2
         WHERE p.id = $1 AND (p.owner_id = $2 OR pm.user_id = $2)
         FOR UPDATE OF p`,
        [projectId, userId]
      );
      const access = accessRows[0];
      if (!access) {
        const error = new Error('Project not found.');
        error.statusCode = 404;
        throw error;
      }
      if (!['OWNER', 'MANAGER', 'MEMBER'].includes(access.role)) {
        const error = new Error('You do not have permission to create project tasks.');
        error.statusCode = 403;
        throw error;
      }
      if (access.status === 'ARCHIVED') {
        const error = new Error('Archived projects cannot receive new tasks.');
        error.statusCode = 409;
        throw error;
      }
    }
    const { rows } = await client.query(
      `INSERT INTO public.tasks
         (project_id, created_by, title, description, status, completed,
          priority, due_date, position, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9,
               CASE WHEN $5::character varying = 'DONE'::character varying
                    THEN CURRENT_TIMESTAMP ELSE NULL END)
       RETURNING id, project_id AS "projectId", created_by AS "createdBy",
                 assigned_to AS "assignedTo", title, description, status,
                 completed, priority, due_date AS "dueDate", position,
                 completed_at AS "completedAt", created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [
        projectId,
        userId,
        title,
        description,
        status,
        status === 'DONE',
        priority,
        dueDate,
        position
      ]
    );
    const task = rows[0];
    await recordActivity(client, {
      userId,
      entityType: 'TASK',
      entityId: task.id,
      action: 'TASK_CREATED',
      newValues: {
        title: task.title,
        projectId: task.projectId,
        status: task.status,
        priority: task.priority
      }
    });
    return task;
  });
}

export async function updateTask({ taskId, userId, input }) {
  return withTransaction(async (client) => {
    const task = await lockTaskForUser(client, taskId, userId);
    if (!task) return null;
    assertCanEdit(task, userId);
    assertProjectActive(task);
    const values = {
      title: input.title ?? task.title,
      description: Object.hasOwn(input, 'description') ? input.description : task.description,
      priority: input.priority ?? task.priority,
      dueDate: Object.hasOwn(input, 'dueDate') ? input.dueDate : task.due_date,
      position: input.position ?? task.position
    };
    const { rows } = await client.query(
      `UPDATE public.tasks
       SET title = $2, description = $3, priority = $4, due_date = $5, position = $6
       WHERE id = $1
       RETURNING id, project_id AS "projectId", created_by AS "createdBy",
                 assigned_to AS "assignedTo", title, description, status,
                 completed, priority, due_date AS "dueDate", position,
                 completed_at AS "completedAt", created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [taskId, values.title, values.description, values.priority, values.dueDate, values.position]
    );
    await recordActivity(client, {
      userId,
      entityType: 'TASK',
      entityId: taskId,
      action: 'TASK_UPDATED',
      oldValues: {
        title: task.title,
        description: task.description,
        priority: task.priority,
        dueDate: task.due_date,
        position: task.position
      },
      newValues: values
    });
    return rows[0];
  });
}

export async function updateTaskStatus({ taskId, userId, status }) {
  return withTransaction(async (client) => {
    const task = await lockTaskForUser(client, taskId, userId);
    if (!task) return null;
    assertCanEdit(task, userId);
    assertProjectActive(task);
    const { rows } = await client.query(
      `UPDATE public.tasks
       SET status = $2::character varying,
           completed = ($2::character varying = 'DONE'::character varying),
           completed_at = CASE
             WHEN $2::character varying = 'DONE'::character varying
               THEN COALESCE(completed_at, CURRENT_TIMESTAMP)
             ELSE NULL
           END
       WHERE id = $1
       RETURNING id, project_id AS "projectId", created_by AS "createdBy",
                 assigned_to AS "assignedTo", title, description, status,
                 completed, priority, due_date AS "dueDate", position,
                 completed_at AS "completedAt", created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [taskId, status]
    );
    await recordActivity(client, {
      userId,
      entityType: 'TASK',
      entityId: taskId,
      action: status === 'DONE' ? 'TASK_COMPLETED' : 'TASK_STATUS_CHANGED',
      oldValues: { status: task.status, completed: task.completed },
      newValues: { status, completed: status === 'DONE' }
    });
    const recipients = new Set([task.created_by, task.assigned_to].filter(Boolean).map(String));
    recipients.delete(String(userId));
    for (const recipientId of recipients) {
      await createNotification(client, {
        userId: recipientId,
        title: 'Task status updated',
        message: `"${task.title}" is now ${status}.`,
        type: 'TASK'
      });
    }
    return rows[0];
  });
}

export async function assignTask({ taskId, userId, assignedTo }) {
  return withTransaction(async (client) => {
    const task = await lockTaskForUser(client, taskId, userId);
    if (!task) return null;
    if (!task.project_id || !['OWNER', 'MANAGER'].includes(task.project_role)) {
      const error = new Error('Only project owners and managers can assign project tasks.');
      error.statusCode = 403;
      throw error;
    }
    assertProjectActive(task);
    if (assignedTo !== null) {
      const member = await client.query(
        `SELECT 1 FROM public.projects p
         LEFT JOIN public.project_members pm
           ON pm.project_id = p.id AND pm.user_id = $2
         WHERE p.id = $1 AND (p.owner_id = $2 OR pm.user_id = $2)`,
        [task.project_id, assignedTo]
      );
      if (!member.rows[0]) {
        const error = new Error('Assignee must be a project member.');
        error.statusCode = 422;
        throw error;
      }
    }
    const { rows } = await client.query(
      `UPDATE public.tasks SET assigned_to = $2 WHERE id = $1
       RETURNING id, project_id AS "projectId", created_by AS "createdBy",
                 assigned_to AS "assignedTo", title, description, status,
                 completed, priority, due_date AS "dueDate", position,
                 completed_at AS "completedAt", created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [taskId, assignedTo]
    );
    await recordActivity(client, {
      userId,
      entityType: 'TASK',
      entityId: taskId,
      action: 'TASK_ASSIGNED',
      oldValues: { assignedTo: task.assigned_to },
      newValues: { assignedTo }
    });
    if (assignedTo && String(assignedTo) !== String(userId)) {
      await createNotification(client, {
        userId: assignedTo,
        title: 'Task assigned to you',
        message: `You were assigned "${task.title}".`,
        type: 'TASK'
      });
    }
    return rows[0];
  });
}

export async function deleteTask({ taskId, userId }) {
  return withTransaction(async (client) => {
    const task = await lockTaskForUser(client, taskId, userId);
    if (!task) return null;
    assertCanManage(task, userId);
    assertProjectActive(task);
    const { rows: attachmentRows } = await client.query(
      'SELECT storage_key AS "storageKey" FROM public.task_attachments WHERE task_id = $1',
      [taskId]
    );
    await recordActivity(client, {
      userId,
      entityType: 'TASK',
      entityId: taskId,
      action: 'TASK_DELETED',
      oldValues: { title: task.title, projectId: task.project_id }
    });
    await client.query('DELETE FROM public.tasks WHERE id = $1', [taskId]);
    return { storageKeys: attachmentRows.map(({ storageKey }) => storageKey) };
  });
}

export async function getTaskRole(taskId, userId, client = pool) {
  const task = await taskForUser(client, taskId, userId);
  if (!task) return null;
  return {
    task,
    role: task.project_role ?? (
      String(task.created_by) === String(userId) ? 'OWNER' :
        String(task.assigned_to) === String(userId) ? 'MEMBER' : null
    )
  };
}

async function taskForUser(client, taskId, userId, forUpdate = false) {
  const { rows } = await client.query(
    `SELECT t.*,
            p.status AS project_status,
            CASE WHEN p.owner_id = $2 THEN 'OWNER' ELSE pm.member_role END AS project_role
     FROM public.tasks t
     LEFT JOIN public.projects p ON p.id = t.project_id
     LEFT JOIN public.project_members pm
       ON pm.project_id = t.project_id AND pm.user_id = $2
     WHERE t.id = $1 AND (
       (t.project_id IS NOT NULL AND (p.owner_id = $2 OR pm.user_id = $2))
       OR (t.project_id IS NULL AND (t.created_by = $2 OR t.assigned_to = $2))
     )
     LIMIT 1 ${forUpdate ? 'FOR UPDATE OF t' : ''}`,
    [taskId, userId]
  );
  return rows[0] ?? null;
}

async function lockTaskForUser(client, taskId, userId) {
  return taskForUser(client, taskId, userId, true);
}

function assertCanEdit(task, userId) {
  const role = task.project_role;
  const isOwnerOrManager = ['OWNER', 'MANAGER'].includes(role);
  const isMemberAllowed = role === 'MEMBER' &&
    (String(task.created_by) === String(userId) || String(task.assigned_to) === String(userId));
  const isPersonalAllowed = !task.project_id &&
    (String(task.created_by) === String(userId) || String(task.assigned_to) === String(userId));
  if (!isOwnerOrManager && !isMemberAllowed && !isPersonalAllowed) {
    const error = new Error('You do not have permission to change this task.');
    error.statusCode = 403;
    throw error;
  }
}

function assertCanManage(task, userId) {
  if (
    task.project_id
      ? !['OWNER', 'MANAGER'].includes(task.project_role)
      : String(task.created_by) !== String(userId)
  ) {
    const error = new Error('You do not have permission to delete this task.');
    error.statusCode = 403;
    throw error;
  }
}

function assertProjectActive(task) {
  if (task.project_status === 'ARCHIVED') {
    const error = new Error('Archived project tasks are read-only.');
    error.statusCode = 409;
    throw error;
  }
}

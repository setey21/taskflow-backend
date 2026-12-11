import { pool } from '../config/database.js';
import { recordActivity, createNotification } from './eventRepository.js';
import { withTransaction } from '../utils/withTransaction.js';

export async function listAccessibleProjects(userId, { page, limit, search }) {
  const values = [userId];
  const filters = ['(p.owner_id = $1 OR pm.user_id = $1)'];
  if (search) {
    values.push(`%${search}%`);
    filters.push(`(p.name ILIKE $${values.length} OR p.description ILIKE $${values.length})`);
  }
  const where = filters.join(' AND ');
  const count = await pool.query(
    `SELECT COUNT(DISTINCT p.id)::int AS total
     FROM public.projects p
     LEFT JOIN public.project_members pm
       ON pm.project_id = p.id AND pm.user_id = $1
     WHERE ${where}`,
    values
  );
  values.push(limit, (page - 1) * limit);
  const { rows } = await pool.query(
    `SELECT DISTINCT p.id, p.name, p.description, p.owner_id AS "ownerId",
            p.status, p.start_date AS "startDate", p.due_date AS "dueDate",
            p.created_at AS "createdAt", p.updated_at AS "updatedAt",
            CASE WHEN p.owner_id = $1 THEN 'OWNER' ELSE pm.member_role END AS "myRole"
     FROM public.projects p
     LEFT JOIN public.project_members pm ON pm.project_id = p.id
     WHERE ${where}
     ORDER BY p.updated_at DESC, p.id DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );

  return { projects: rows, total: count.rows[0].total };
}

export async function findAccessibleProject(projectId, userId) {
  const { rows } = await pool.query(
    `SELECT p.id, p.name, p.description, p.owner_id AS "ownerId",
            p.status, p.start_date AS "startDate", p.due_date AS "dueDate",
            p.created_at AS "createdAt", p.updated_at AS "updatedAt",
            CASE WHEN p.owner_id = $2 THEN 'OWNER' ELSE pm.member_role END AS "myRole"
     FROM public.projects p
     LEFT JOIN public.project_members pm
       ON pm.project_id = p.id AND pm.user_id = $2
     WHERE p.id = $1 AND (p.owner_id = $2 OR pm.user_id = $2)
     LIMIT 1`,
    [projectId, userId]
  );

  return rows[0] ?? null;
}

export async function createProject({ userId, name, description, startDate, dueDate }) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO public.projects (name, description, owner_id, start_date, due_date)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, description, owner_id AS "ownerId", status,
                 start_date AS "startDate", due_date AS "dueDate",
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [name, description, userId, startDate, dueDate]
    );
    const project = rows[0];

    await client.query(
      `INSERT INTO public.project_members (project_id, user_id, member_role)
       VALUES ($1, $2, 'OWNER')`,
      [project.id, userId]
    );
    await recordActivity(client, {
      userId,
      entityType: 'PROJECT',
      entityId: project.id,
      action: 'PROJECT_CREATED',
      newValues: { name: project.name }
    });

    return project;
  });
}

export async function updateProject({
  projectId,
  userId,
  name,
  description,
  startDate,
  dueDate
}) {
  return withTransaction(async (client) => {
    const current = await lockProjectForWrite(client, projectId);
    if (!current) return null;
    await requireProjectRole(client, projectId, userId, ['OWNER', 'MANAGER']);
    if (current.status === 'ARCHIVED') {
      const error = new Error('Archived projects cannot be changed.');
      error.statusCode = 409;
      throw error;
    }

    const { rows } = await client.query(
      `UPDATE public.projects
       SET name = $2, description = $3, start_date = $4, due_date = $5
       WHERE id = $1
       RETURNING id, name, description, owner_id AS "ownerId", status,
                 start_date AS "startDate", due_date AS "dueDate",
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [projectId, name, description, startDate, dueDate]
    );
    await recordActivity(client, {
      userId,
      entityType: 'PROJECT',
      entityId: projectId,
      action: 'PROJECT_UPDATED',
      oldValues: {
        name: current.name,
        description: current.description,
        startDate: current.start_date,
        dueDate: current.due_date
      },
      newValues: { name, description, startDate, dueDate }
    });
    return rows[0];
  });
}

export async function archiveProject({ projectId, userId }) {
  return withTransaction(async (client) => {
    const current = await lockProjectForWrite(client, projectId);
    if (!current) return null;
    await requireProjectRole(client, projectId, userId, ['OWNER']);
    const { rows } = await client.query(
      `UPDATE public.projects SET status = 'ARCHIVED'
       WHERE id = $1
       RETURNING id, name, description, owner_id AS "ownerId", status,
                 start_date AS "startDate", due_date AS "dueDate",
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [projectId]
    );
    await recordActivity(client, {
      userId,
      entityType: 'PROJECT',
      entityId: projectId,
      action: 'PROJECT_ARCHIVED',
      oldValues: { status: current.status },
      newValues: { status: 'ARCHIVED' }
    });
    return rows[0];
  });
}

export async function deleteProject({ projectId, userId }) {
  return withTransaction(async (client) => {
    const project = await lockProjectForWrite(client, projectId);
    if (!project) return null;
    await requireProjectRole(client, projectId, userId, ['OWNER']);

    await client.query(
      'UPDATE public.tasks SET project_id = NULL WHERE project_id = $1',
      [projectId]
    );
    await recordActivity(client, {
      userId,
      entityType: 'PROJECT',
      entityId: projectId,
      action: 'PROJECT_DELETED',
      oldValues: { name: project.name, ownerId: project.owner_id }
    });
    await client.query('DELETE FROM public.projects WHERE id = $1', [projectId]);
    return true;
  });
}

export async function listProjectMembers(projectId) {
  const { rows } = await pool.query(
    `SELECT * FROM (
       SELECT u.id AS "userId", u.full_name AS "fullName", u.email,
            'OWNER'::text AS role, pm.joined_at AS "joinedAt"
       FROM public.projects p
       JOIN public.users u ON u.id = p.owner_id
       LEFT JOIN public.project_members pm
         ON pm.project_id = p.id AND pm.user_id = p.owner_id
       WHERE p.id = $1
       UNION ALL
       SELECT u.id AS "userId", u.full_name AS "fullName", u.email,
            pm.member_role AS role, pm.joined_at AS "joinedAt"
       FROM public.project_members pm
       JOIN public.projects p ON p.id = pm.project_id
       JOIN public.users u ON u.id = pm.user_id
       WHERE pm.project_id = $1 AND pm.user_id <> p.owner_id
     ) members
     ORDER BY CASE role WHEN 'OWNER' THEN 0 WHEN 'MANAGER' THEN 1 ELSE 2 END,
              "fullName", "userId"`,
    [projectId]
  );
  return rows;
}

export async function addProjectMember({ projectId, actorId, userId, role }) {
  return withTransaction(async (client) => {
    const project = await lockProjectForWrite(client, projectId);
    if (!project) return null;
    await requireProjectRole(client, projectId, actorId, ['OWNER', 'MANAGER']);
    if (project.status === 'ARCHIVED') {
      const error = new Error('Archived projects cannot have members added.');
      error.statusCode = 409;
      throw error;
    }
    if (String(project.owner_id) === String(userId)) {
      const error = new Error('The project owner is already a project member.');
      error.statusCode = 409;
      throw error;
    }
    const actorRole = await projectRole(client, projectId, actorId);
    if (actorRole === 'MANAGER' && !['MEMBER', 'VIEWER'].includes(role)) {
      const error = new Error('Managers may add only MEMBER or VIEWER roles.');
      error.statusCode = 403;
      throw error;
    }
    const target = await client.query(
      'SELECT id FROM public.users WHERE id = $1 AND is_active = TRUE',
      [userId]
    );
    if (!target.rows[0]) {
      const error = new Error('Active user not found.');
      error.statusCode = 404;
      throw error;
    }
    const { rows } = await client.query(
      `INSERT INTO public.project_members (project_id, user_id, member_role)
       VALUES ($1, $2, $3)
       RETURNING project_id AS "projectId", user_id AS "userId",
                 member_role AS role, joined_at AS "joinedAt"`,
      [projectId, userId, role]
    );
    await recordActivity(client, {
      userId: actorId,
      entityType: 'PROJECT',
      entityId: projectId,
      action: 'PROJECT_MEMBER_ADDED',
      newValues: { userId, role }
    });
    await createNotification(client, {
      userId,
      title: 'Added to a project',
      message: `You were added to "${project.name}" as ${role}.`,
      type: 'PROJECT'
    });
    return rows[0];
  });
}

export async function updateProjectMember({ projectId, actorId, userId, role }) {
  return withTransaction(async (client) => {
    const project = await lockProjectForWrite(client, projectId);
    if (!project) return null;
    await requireProjectRole(client, projectId, actorId, ['OWNER']);
    const current = await client.query(
      `SELECT member_role FROM public.project_members
       WHERE project_id = $1 AND user_id = $2 FOR UPDATE`,
      [projectId, userId]
    );

    if (role === 'OWNER') {
      const target = await client.query(
        'SELECT id FROM public.users WHERE id = $1 AND is_active = TRUE',
        [userId]
      );
      if (!target.rows[0]) {
        const error = new Error('Active user not found.');
        error.statusCode = 404;
        throw error;
      }
      await client.query(
        `UPDATE public.project_members SET member_role = 'MANAGER'
         WHERE project_id = $1 AND user_id = $2`,
        [projectId, project.owner_id]
      );
      await client.query(
        'UPDATE public.projects SET owner_id = $2 WHERE id = $1',
        [projectId, userId]
      );
      await client.query(
        `INSERT INTO public.project_members (project_id, user_id, member_role)
         VALUES ($1, $2, 'OWNER')
         ON CONFLICT (project_id, user_id)
         DO UPDATE SET member_role = 'OWNER'`,
        [projectId, userId]
      );
      await recordActivity(client, {
        userId: actorId,
        entityType: 'PROJECT',
        entityId: projectId,
        action: 'PROJECT_MEMBER_ROLE_CHANGED',
        oldValues: { ownerId: project.owner_id },
        newValues: { ownerId: userId }
      });
      await createNotification(client, {
        userId,
        title: 'Project ownership transferred',
        message: `You are now the owner of "${project.name}".`,
        type: 'PROJECT'
      });
      const transferred = await client.query(
        `SELECT project_id AS "projectId", user_id AS "userId",
                member_role AS role, joined_at AS "joinedAt"
         FROM public.project_members WHERE project_id = $1 AND user_id = $2`,
        [projectId, userId]
      );
      return transferred.rows[0];
    }
    if (!current.rows[0]) return null;
    if (project.owner_id === userId || current.rows[0].member_role === 'OWNER') {
      const error = new Error('Transfer ownership before changing the owner role.');
      error.statusCode = 409;
      throw error;
    }
    const { rows } = await client.query(
      `UPDATE public.project_members SET member_role = $3
       WHERE project_id = $1 AND user_id = $2
       RETURNING project_id AS "projectId", user_id AS "userId",
                 member_role AS role, joined_at AS "joinedAt"`,
      [projectId, userId, role]
    );
    await recordActivity(client, {
      userId: actorId,
      entityType: 'PROJECT',
      entityId: projectId,
      action: 'PROJECT_MEMBER_ROLE_CHANGED',
      oldValues: { userId, role: current.rows[0].member_role },
      newValues: { userId, role }
    });
    await createNotification(client, {
      userId,
      title: 'Project membership changed',
      message: `Your role in "${project.name}" is now ${role}.`,
      type: 'PROJECT'
    });
    return rows[0];
  });
}

export async function removeProjectMember({ projectId, actorId, userId }) {
  return withTransaction(async (client) => {
    const project = await lockProjectForWrite(client, projectId);
    if (!project) return null;
    await requireProjectRole(client, projectId, actorId, ['OWNER', 'MANAGER']);
    const actorRole = await projectRole(client, projectId, actorId);
    if (actorRole === 'MANAGER') {
      const target = await projectRole(client, projectId, userId);
      if (target === 'OWNER' || target === 'MANAGER') {
        const error = new Error('Managers cannot remove owners or managers.');
        error.statusCode = 403;
        throw error;
      }
    }
    if (project.owner_id === userId) {
      const error = new Error('Transfer project ownership before removing the owner.');
      error.statusCode = 409;
      throw error;
    }
    const { rowCount } = await client.query(
      'DELETE FROM public.project_members WHERE project_id = $1 AND user_id = $2',
      [projectId, userId]
    );
    if (!rowCount) return null;
    await recordActivity(client, {
      userId: actorId,
      entityType: 'PROJECT',
      entityId: projectId,
      action: 'PROJECT_MEMBER_REMOVED',
      oldValues: { userId }
    });
    const target = await client.query('SELECT name FROM public.users WHERE id = $1', [userId]);
    if (target.rows[0]) {
      await createNotification(client, {
        userId,
        title: 'Removed from a project',
        message: `You were removed from "${project.name}".`,
        type: 'PROJECT'
      });
    }
    return true;
  });
}

export async function getProjectRole(projectId, userId, client = pool) {
  const { rows } = await client.query(
    `SELECT p.id, p.status,
            CASE WHEN p.owner_id = $2 THEN 'OWNER' ELSE pm.member_role END AS role
     FROM public.projects p
     LEFT JOIN public.project_members pm
       ON pm.project_id = p.id AND pm.user_id = $2
     WHERE p.id = $1 AND (p.owner_id = $2 OR pm.user_id = $2)
     LIMIT 1`,
    [projectId, userId]
  );
  return rows[0] ?? null;
}

async function lockProjectForWrite(client, projectId) {
  const { rows } = await client.query(
    'SELECT id, name, description, owner_id, status, start_date, due_date FROM public.projects WHERE id = $1 FOR UPDATE',
    [projectId]
  );
  return rows[0] ?? null;
}

async function projectRole(client, projectId, userId) {
  const access = await getProjectRole(projectId, userId, client);
  return access?.role ?? null;
}

async function requireProjectRole(client, projectId, userId, roles) {
  const role = await projectRole(client, projectId, userId);
  if (!role || !roles.includes(role)) {
    const error = new Error('You do not have permission to manage this project.');
    error.statusCode = role ? 403 : 404;
    throw error;
  }
}

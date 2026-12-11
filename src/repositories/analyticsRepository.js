import { pool } from '../config/database.js';

const accessibleTaskCondition = `(
  (t.project_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.projects p
    LEFT JOIN public.project_members pm
      ON pm.project_id = p.id AND pm.user_id = $1
    WHERE p.id = t.project_id AND (p.owner_id = $1 OR pm.user_id = $1)
  ))
  OR (t.project_id IS NULL AND (t.created_by = $1 OR t.assigned_to = $1))
)`;

const accessibleProjectCondition = `(p.owner_id = $1 OR EXISTS (
  SELECT 1 FROM public.project_members pm
  WHERE pm.project_id = p.id AND pm.user_id = $1
))`;

export async function getDashboard(userId) {
  const [summary, statuses, priorities, recentProjects, recentTasks, upcomingTasks, recentActivity] =
    await Promise.all([
      pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM public.projects p WHERE ${accessibleProjectCondition}) AS "totalProjects",
           COUNT(*)::int AS "totalTasks",
           COUNT(*) FILTER (
             WHERE t.created_by = $1 OR t.assigned_to = $1
           )::int AS "myTasks",
           COUNT(*) FILTER (WHERE t.status = 'DONE')::int AS "completedTasks",
           COUNT(*) FILTER (WHERE t.status = 'IN_PROGRESS')::int AS "inProgressTasks",
           COUNT(*) FILTER (WHERE t.status IN ('TODO', 'IN_PROGRESS', 'IN_REVIEW'))::int AS "pendingTasks",
           COUNT(*) FILTER (
             WHERE t.due_date < CURRENT_DATE AND t.status NOT IN ('DONE', 'CANCELLED')
           )::int AS "overdueTasks"
         FROM public.tasks t WHERE ${accessibleTaskCondition}`,
        [userId]
      ),
      pool.query(
        `SELECT COALESCE(jsonb_object_agg(status, total), '{}'::jsonb) AS values
         FROM (
           SELECT t.status, COUNT(*)::int AS total
           FROM public.tasks t
           WHERE ${accessibleTaskCondition}
           GROUP BY t.status
         ) grouped`,
        [userId]
      ),
      pool.query(
        `SELECT COALESCE(jsonb_object_agg(priority, total), '{}'::jsonb) AS values
         FROM (
           SELECT t.priority, COUNT(*)::int AS total
           FROM public.tasks t
           WHERE ${accessibleTaskCondition}
           GROUP BY t.priority
         ) grouped`,
        [userId]
      ),
      pool.query(
        `SELECT p.id, p.name, p.description, p.owner_id AS "ownerId",
                  p.status, p.start_date AS "startDate", p.due_date AS "dueDate",
                  p.created_at AS "createdAt", p.updated_at AS "updatedAt"
           FROM public.projects p
           WHERE ${accessibleProjectCondition}
           ORDER BY p.updated_at DESC, p.id DESC LIMIT 5`,
        [userId]
      ),
      pool.query(
        `SELECT t.id, t.title, t.status, t.priority,
                t.project_id AS "projectId", t.created_at AS "createdAt"
         FROM public.tasks t
         WHERE ${accessibleTaskCondition}
         ORDER BY t.created_at DESC, t.id DESC LIMIT 10`,
        [userId]
      ),
      pool.query(
        `SELECT t.id, t.title, t.status, t.priority,
                t.project_id AS "projectId", t.due_date AS "dueDate"
         FROM public.tasks t
         WHERE ${accessibleTaskCondition}
           AND t.due_date >= CURRENT_DATE
           AND t.due_date < CURRENT_DATE + INTERVAL '8 days'
           AND t.status NOT IN ('DONE', 'CANCELLED')
         ORDER BY t.due_date, t.id LIMIT 10`,
        [userId]
      ),
      pool.query(
        `SELECT a.id, a.entity_type AS "entityType", a.entity_id AS "entityId",
                a.action, a.old_values AS "oldValues", a.new_values AS "newValues",
                a.created_at AS "createdAt", u.full_name AS "actorName"
         FROM public.activity_logs a
         LEFT JOIN public.users u ON u.id = a.user_id
         WHERE (
           (a.entity_type = 'TASK' AND EXISTS (
             SELECT 1 FROM public.tasks t
             WHERE t.id = a.entity_id AND ${accessibleTaskCondition}
           ))
           OR (a.entity_type = 'PROJECT' AND EXISTS (
             SELECT 1 FROM public.projects p
             WHERE p.id = a.entity_id AND ${accessibleProjectCondition}
           ))
         )
         ORDER BY a.created_at DESC, a.id DESC LIMIT 10`,
        [userId]
      )
    ]);

  return {
    ...summary.rows[0],
    tasksByStatus: statuses.rows[0].values,
    tasksByPriority: priorities.rows[0].values,
    recentProjects: recentProjects.rows,
    recentlyCreatedTasks: recentTasks.rows,
    upcomingDeadlines: upcomingTasks.rows,
    recentActivity: recentActivity.rows
  };
}

export async function listVisibleActivity(userId, { page, limit }) {
  const offset = (page - 1) * limit;
  const where = `(
    a.user_id = $1
    OR (a.entity_type = 'TASK' AND EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = a.entity_id AND ${accessibleTaskCondition}
    ))
    OR (a.entity_type = 'PROJECT' AND EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = a.entity_id AND ${accessibleProjectCondition}
    ))
  )`;
  const count = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM public.activity_logs a
     WHERE ${where}`,
    [userId]
  );
  const { rows } = await pool.query(
    `SELECT a.id, a.entity_type AS "entityType", a.entity_id AS "entityId",
            a.action, a.old_values AS "oldValues", a.new_values AS "newValues",
            a.created_at AS "createdAt", u.full_name AS "actorName"
     FROM public.activity_logs a
     LEFT JOIN public.users u ON u.id = a.user_id
     WHERE ${where}
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );
  return { activity: rows, total: count.rows[0].total };
}

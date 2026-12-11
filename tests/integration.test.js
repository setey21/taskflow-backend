import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
let pool;
let server;
let baseUrl;
let admin;
let ordinaryUser;
let adminToken;
let userToken;
let emailPrefix;
const productIds = [];
const taskIds = [];
const projectIds = [];
const userIds = [];

async function request(method, path, { token, body } = {}) {
  const headers = {};

  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  let data;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

test('API integration tests use a separate PostgreSQL test database', {
  skip: !testDatabaseUrl && 'Set TEST_DATABASE_URL to run real PostgreSQL integration tests.'
}, async (t) => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL must identify the non-test database.');
  const productionUrl = new URL(process.env.DATABASE_URL);
  const isolatedUrl = new URL(testDatabaseUrl);
  assert.notEqual(
    `${productionUrl.host}${productionUrl.pathname}`,
    `${isolatedUrl.host}${isolatedUrl.pathname}`,
    'TEST_DATABASE_URL must not point to the same database as DATABASE_URL.'
  );
  process.env.DATABASE_URL = testDatabaseUrl;

  const [{ default: app }, database, userRepository, tokenUtils, bcryptModule] =
    await Promise.all([
      import('../src/app.js'),
      import('../src/config/database.js'),
      import('../src/repositories/userRepository.js'),
      import('../src/utils/generateToken.js'),
      import('bcrypt')
    ]);
  pool = database.pool;
  emailPrefix = `integration-${randomUUID()}`;

  await pool.query('SELECT id FROM public.users LIMIT 0');
  await pool.query('SELECT id FROM public.products LIMIT 0');
  await pool.query('SELECT id FROM public.tasks LIMIT 0');
  const adminEmail = `${emailPrefix}-admin@example.test`;
  const userEmail = `${emailPrefix}-user@example.test`;
  const passwordHash = await bcryptModule.default.hash('TestPassword123!', 4);
  admin = await userRepository.createUser({
    fullName: 'Integration Admin',
    email: adminEmail,
    passwordHash,
    role: 'ADMIN'
  });
  ordinaryUser = await userRepository.createUser({
    fullName: 'Integration User',
    email: userEmail,
    passwordHash,
    role: 'USER'
  });
  userIds.push(admin.id, ordinaryUser.id);
  adminToken = tokenUtils.signAccessToken(admin.id);
  userToken = tokenUtils.signAccessToken(ordinaryUser.id);

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  await t.test('authentication and product permissions', async () => {
    assert.equal((await request('GET', '/api/v1/products')).status, 401);
    assert.equal(
      (await request('GET', '/api/v1/products', { token: 'invalid-token' })).status,
      401
    );
    assert.equal(
      (await request('POST', '/api/v1/products', {
        token: userToken,
        body: {}
      })).status,
      403
    );
  });

  await t.test('task CRUD, ownership, authentication, and database persistence', async () => {
    assert.equal((await request('GET', '/api/v1/tasks')).status, 401);
    assert.equal(
      (await request('POST', '/api/v1/tasks', {
        body: { title: 'No token' }
      })).status,
      401
    );

    const created = await request('POST', '/api/v1/tasks', {
      token: userToken,
      body: {
        title: 'Integration task',
        description: 'Task ownership fixture',
        created_by: admin.id,
        userId: admin.id
      }
    });
    assert.equal(created.status, 422, 'clients cannot submit ownership fields');

    const validTask = await request('POST', '/api/v1/tasks', {
      token: userToken,
      body: {
        title: 'Integration task',
        description: 'Task ownership fixture'
      }
    });
    assert.equal(validTask.status, 201);
    const taskId = validTask.data.data.id;
    taskIds.push(taskId);

    const stored = await pool.query(
      'SELECT created_by, title, completed FROM public.tasks WHERE id = $1',
      [taskId]
    );
    assert.equal(String(stored.rows[0].created_by), String(ordinaryUser.id));
    assert.equal(stored.rows[0].title, 'Integration task');
    assert.equal(stored.rows[0].completed, false);

    const listed = await request('GET', '/api/v1/tasks?page=1&limit=5', {
      token: userToken
    });
    assert.equal(listed.status, 200);
    assert.equal(listed.data.data.some((task) => String(task.id) === String(taskId)), true);

    const fetched = await request('GET', `/api/v1/tasks/${taskId}`, {
      token: userToken
    });
    assert.equal(fetched.status, 200);

    const otherOwnerRead = await request('GET', `/api/v1/tasks/${taskId}`, {
      token: adminToken
    });
    assert.equal(otherOwnerRead.status, 404);
    assert.equal((await request('PUT', `/api/v1/tasks/${taskId}`, {
      token: adminToken,
      body: { title: 'Unauthorized update', description: null }
    })).status, 404);
    assert.equal((await request('PATCH', `/api/v1/tasks/${taskId}/completion`, {
      token: adminToken,
      body: { completed: true }
    })).status, 404);
    assert.equal((await request('DELETE', `/api/v1/tasks/${taskId}`, {
      token: adminToken
    })).status, 404);

    const updated = await request('PUT', `/api/v1/tasks/${taskId}`, {
      token: userToken,
      body: { title: 'Updated integration task', description: 'Updated fixture' }
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.data.title, 'Updated integration task');

    const completed = await request('PATCH', `/api/v1/tasks/${taskId}/completion`, {
      token: userToken,
      body: { completed: true }
    });
    assert.equal(completed.status, 200);
    assert.equal(completed.data.data.completed, true);

    const uncompleted = await request('PATCH', `/api/v1/tasks/${taskId}/completion`, {
      token: userToken,
      body: { completed: false }
    });
    assert.equal(uncompleted.status, 200);
    assert.equal(uncompleted.data.data.completed, false);

    const databaseCheck = await pool.query(
      'SELECT title, description, completed FROM public.tasks WHERE id = $1',
      [taskId]
    );
    assert.equal(databaseCheck.rows[0].title, 'Updated integration task');
    assert.equal(databaseCheck.rows[0].completed, false);

    assert.equal((await request('GET', '/api/v1/tasks?completed=bad', {
      token: userToken
    })).status, 422);
    assert.equal((await request('GET', `/api/v1/tasks/${taskId}`, {
      token: 'invalid-token'
    })).status, 401);

    const deleted = await request('DELETE', `/api/v1/tasks/${taskId}`, {
      token: userToken
    });
    assert.equal(deleted.status, 200);
    const deletedCheck = await pool.query(
      'SELECT COUNT(*)::int AS count FROM public.tasks WHERE id = $1',
      [taskId]
    );
    assert.equal(deletedCheck.rows[0].count, 0);
    taskIds.pop();
  });

  await t.test('project membership, project tasks, comments, labels, notifications, and analytics', async () => {
    const outsider = await userRepository.createUser({
      fullName: 'Integration Outsider',
      email: `${emailPrefix}-outsider@example.test`,
      passwordHash,
      role: 'USER'
    });
    userIds.push(outsider.id);
    const outsiderToken = tokenUtils.signAccessToken(outsider.id);

    const createdProject = await request('POST', '/api/v1/projects', {
      token: adminToken,
      body: {
        name: 'Integration Project',
        description: 'Project-management integration fixture'
      }
    });
    assert.equal(createdProject.status, 201);
    const projectId = createdProject.data.data.id;
    projectIds.push(projectId);

    assert.equal((await request('GET', `/api/v1/projects/${projectId}`, {
      token: outsiderToken
    })).status, 404);
    const addedMember = await request('POST', `/api/v1/projects/${projectId}/members`, {
      token: adminToken,
      body: { userId: ordinaryUser.id, role: 'MEMBER' }
    });
    assert.equal(addedMember.status, 201);

    const projectTask = await request('POST', `/api/v1/projects/${projectId}/tasks`, {
      token: userToken,
      body: { title: 'Project task', priority: 'HIGH' }
    });
    assert.equal(projectTask.status, 201);
    const taskId = projectTask.data.data.id;
    taskIds.push(taskId);
    assert.equal((await request('GET', `/api/v1/tasks/${taskId}`, {
      token: outsiderToken
    })).status, 404);

    const comment = await request('POST', `/api/v1/tasks/${taskId}/comments`, {
      token: userToken,
      body: { content: 'A project comment' }
    });
    assert.equal(comment.status, 201);
    const commentId = comment.data.data.id;
    assert.equal((await request('GET', `/api/v1/tasks/${taskId}/comments`, {
      token: adminToken
    })).status, 200);
    assert.equal((await request('PUT', `/api/v1/tasks/${taskId}/comments/${commentId}`, {
      token: userToken,
      body: { content: 'Edited project comment' }
    })).status, 200);

    const label = await request('POST', `/api/v1/projects/${projectId}/labels`, {
      token: adminToken,
      body: { name: 'Integration label', color: '#123ABC' }
    });
    assert.equal(label.status, 201);
    const labelId = label.data.data.id;
    assert.equal((await request('POST', `/api/v1/tasks/${taskId}/labels`, {
      token: userToken,
      body: { labelId }
    })).status, 200);
    assert.equal((await request('GET', `/api/v1/tasks/${taskId}/labels`, {
      token: userToken
    })).data.data.length, 1);
    assert.equal((await request('DELETE', `/api/v1/tasks/${taskId}/labels/${labelId}`, {
      token: userToken
    })).status, 200);
    assert.equal((await request('DELETE', `/api/v1/tasks/${taskId}/comments/${commentId}`, {
      token: userToken
    })).status, 200);

    const assignment = await request('PATCH', `/api/v1/tasks/${taskId}/assignment`, {
      token: adminToken,
      body: { assignedTo: ordinaryUser.id }
    });
    assert.equal(assignment.status, 200);
    const completion = await request('PATCH', `/api/v1/tasks/${taskId}/status`, {
      token: adminToken,
      body: { status: 'DONE' }
    });
    assert.equal(completion.status, 200);
    assert.equal(completion.data.data.completed, true);

    const storedTask = await pool.query(
      'SELECT status, completed, assigned_to FROM public.tasks WHERE id = $1',
      [taskId]
    );
    assert.equal(storedTask.rows[0].status, 'DONE');
    assert.equal(storedTask.rows[0].completed, true);
    assert.equal(String(storedTask.rows[0].assigned_to), String(ordinaryUser.id));
    assert.equal((await request('GET', '/api/v1/notifications?unreadOnly=true', {
      token: userToken
    })).status, 200);
    const dashboard = await request('GET', '/api/v1/analytics/dashboard', {
      token: adminToken
    });
    assert.equal(dashboard.status, 200);
    assert.ok(dashboard.data.data.totalProjects >= 1);
    assert.ok(dashboard.data.data.totalTasks >= 1);
    assert.ok(Object.hasOwn(dashboard.data.data, 'myTasks'));
    assert.ok(Object.hasOwn(dashboard.data.data, 'inProgressTasks'));
    assert.ok(Object.hasOwn(dashboard.data.data, 'recentProjects'));
    assert.ok(Object.hasOwn(dashboard.data.data, 'tasksByStatus'));
    assert.ok(Object.hasOwn(dashboard.data.data, 'tasksByPriority'));
    assert.equal((await request('GET', '/api/v1/analytics/activity?page=1&limit=20', {
      token: adminToken
    })).status, 200);

    assert.equal((await request('PATCH', `/api/v1/projects/${projectId}/archive`, {
      token: adminToken
    })).status, 200);
    assert.equal((await request('PATCH', `/api/v1/tasks/${taskId}/status`, {
      token: adminToken,
      body: { status: 'TODO' }
    })).status, 409);
    assert.equal((await request('DELETE', `/api/v1/projects/${projectId}`, {
      token: userToken
    })).status, 403);
    assert.equal((await request('DELETE', `/api/v1/projects/${projectId}`, {
      token: adminToken
    })).status, 200);
    const detachedTask = await pool.query(
      'SELECT project_id FROM public.tasks WHERE id = $1',
      [taskId]
    );
    assert.equal(detachedTask.rows[0].project_id, null);
  });

  let productId;
  await t.test('product CRUD, search, status, and duplicate SKU', async () => {
    const sku = `IT-${randomUUID()}`;
    const createResult = await request('POST', '/api/v1/products', {
      token: adminToken,
      body: {
        name: 'Integration Laptop',
        sku,
        description: 'Integration fixture',
        category: 'Testing',
        price: 99.95,
        quantity: 4
      }
    });
    assert.equal(createResult.status, 201);
    productId = createResult.data.data.id;
    productIds.push(productId);

    const duplicate = await request('POST', '/api/v1/products', {
      token: adminToken,
      body: {
        name: 'Duplicate',
        sku: sku.toLowerCase(),
        price: 1,
        quantity: 1
      }
    });
    assert.equal(duplicate.status, 409);

    const listed = await request(
      'GET',
      '/api/v1/products?search=Integration%20Laptop&category=Testing&page=1&limit=5&sortBy=price&order=asc',
      { token: userToken }
    );
    assert.equal(listed.status, 200);
    assert.equal(listed.data.pagination.total, 1);
    assert.equal(listed.data.data[0].id, productId);

    const fetched = await request('GET', `/api/v1/products/${productId}`, {
      token: userToken
    });
    assert.equal(fetched.status, 200);
    assert.equal(
      (await request('GET', '/api/v1/products/99999999999999999999', {
        token: userToken
      })).status,
      422
    );
    const missingProductId = (BigInt(productId) + 999999n).toString();
    assert.equal(
      (await request('GET', `/api/v1/products/${missingProductId}`, {
        token: userToken
      })).status,
      404
    );

    const invalidUpdate = await request('PUT', `/api/v1/products/${productId}`, {
      token: adminToken,
      body: {
        name: 'Invalid',
        sku,
        price: -2,
        quantity: 0
      }
    });
    assert.equal(invalidUpdate.status, 422);

    const updated = await request('PUT', `/api/v1/products/${productId}`, {
      token: adminToken,
      body: {
        name: 'Updated Integration Laptop',
        sku,
        category: 'Testing',
        price: 125,
        quantity: 8
      }
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.data.price, 125);

    const deactivated = await request(
      'PATCH',
      `/api/v1/products/${productId}/status`,
      { token: adminToken, body: { isActive: false } }
    );
    assert.equal(deactivated.status, 200);
    const activeList = await request('GET', '/api/v1/products', {
      token: userToken
    });
    assert.equal(activeList.data.data.some((product) => product.id === productId), false);

    const reactivated = await request(
      'PATCH',
      `/api/v1/products/${productId}/status`,
      { token: adminToken, body: { isActive: true } }
    );
    assert.equal(reactivated.status, 200);

    const deleted = await request('DELETE', `/api/v1/products/${productId}`, {
      token: adminToken
    });
    assert.equal(deleted.status, 200);
    assert.equal(
      (await request('GET', `/api/v1/products/${productId}`, { token: userToken })).data.data.isActive,
      false
    );
  });

  await t.test('user management and role permissions', async () => {
    assert.equal((await request('GET', '/api/v1/users', { token: userToken })).status, 403);

    const created = await request('POST', '/api/v1/users', {
      token: adminToken,
      body: {
        fullName: 'Managed Integration User',
        email: `${emailPrefix}-managed@example.test`,
        password: 'TestPassword123!'
      }
    });
    assert.equal(created.status, 201);
    const managedId = created.data.data.id;
    userIds.push(managedId);
    assert.equal(created.data.data.role.toUpperCase(), 'USER');
    assert.equal(Object.hasOwn(created.data.data, 'passwordHash'), false);

    const duplicateEmail = await request('POST', '/api/v1/users', {
      token: adminToken,
      body: {
        fullName: 'Duplicate User',
        email: `${emailPrefix}-managed@example.test`,
        password: 'TestPassword123!'
      }
    });
    assert.equal(duplicateEmail.status, 409);

    const userLogin = await request('POST', '/api/v1/auth/login', {
      body: {
        email: `${emailPrefix}-managed@example.test`,
        password: 'TestPassword123!'
      }
    });
    assert.equal(userLogin.status, 200);

    const listed = await request('GET', '/api/v1/users?search=Managed%20Integration', {
      token: adminToken
    });
    assert.equal(listed.status, 200);
    assert.equal(listed.data.pagination.total, 1);

    assert.equal((await request('GET', `/api/v1/users/${managedId}`, {
      token: adminToken
    })).status, 200);

    const updated = await request('PUT', `/api/v1/users/${managedId}`, {
      token: adminToken,
      body: {
        fullName: 'Updated Managed User',
        email: `${emailPrefix}-updated@example.test`
      }
    });
    assert.equal(updated.status, 200);

    const roleChanged = await request('PATCH', `/api/v1/users/${managedId}/role`, {
      token: adminToken,
      body: { role: 'ADMIN' }
    });
    assert.equal(roleChanged.status, 200);
    assert.equal(roleChanged.data.data.role.toUpperCase(), 'ADMIN');

    const selfRoleChange = await request('PATCH', `/api/v1/users/${admin.id}/role`, {
      token: adminToken,
      body: { role: 'USER' }
    });
    assert.equal(selfRoleChange.status, 400);
    const selfDeactivation = await request('DELETE', `/api/v1/users/${admin.id}`, {
      token: adminToken
    });
    assert.equal(selfDeactivation.status, 400);

    const deactivated = await request('PATCH', `/api/v1/users/${managedId}/status`, {
      token: adminToken,
      body: { isActive: false }
    });
    assert.equal(deactivated.status, 200);
    const reactivated = await request('PATCH', `/api/v1/users/${managedId}/status`, {
      token: adminToken,
      body: { isActive: true }
    });
    assert.equal(reactivated.status, 200);

    const deactivatedUser = await request('DELETE', `/api/v1/users/${managedId}`, {
      token: adminToken
    });
    assert.equal(deactivatedUser.status, 200);
    assert.equal(deactivatedUser.data.data.isActive, false);
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  if (pool) {
    try {
      if (userIds.length > 0) {
        await pool.query('DELETE FROM public.notifications WHERE user_id = ANY($1::bigint[])', [userIds]);
        await pool.query('DELETE FROM public.activity_logs WHERE user_id = ANY($1::bigint[])', [userIds]);
      }
      if (projectIds.length > 0) {
        await pool.query('DELETE FROM public.labels WHERE project_id = ANY($1::bigint[])', [projectIds]);
      }
      if (productIds.length > 0) {
        await pool.query('DELETE FROM public.products WHERE id = ANY($1::bigint[])', [productIds]);
      }
      if (taskIds.length > 0) {
        await pool.query('DELETE FROM public.tasks WHERE id = ANY($1::bigint[])', [taskIds]);
      }
      if (projectIds.length > 0) {
        await pool.query('DELETE FROM public.projects WHERE id = ANY($1::bigint[])', [projectIds]);
      }
      if (userIds.length > 0) {
        await pool.query('DELETE FROM public.users WHERE id = ANY($1::bigint[])', [userIds]);
      }
    } finally {
      await pool.end();
    }
  }
});

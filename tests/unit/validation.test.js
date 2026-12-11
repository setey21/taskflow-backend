import assert from 'node:assert/strict';
import express from 'express';
import { after, test } from 'node:test';
import { requireRole } from '../../src/middleware/roleMiddleware.js';
import {
  createProductRules,
  productIdRules,
  validateProductRequest
} from '../../src/validators/productValidator.js';
import {
  createUserRules,
  validateUserRequest
} from '../../src/validators/userValidator.js';
import {
  createTaskRules,
  taskAssignmentRules,
  taskCompletionRules,
  taskStatusRules,
  validateTaskRequest
} from '../../src/validators/taskValidator.js';

async function startValidationServer(method, path, rules, validate) {
  const app = express();
  app.use(express.json());
  app[method](path, ...rules, validate, (request, response) => {
    return response.status(200).json({ body: request.body, params: request.params });
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));

  return {
    server,
    url: `http://127.0.0.1:${server.address().port}${path}`
  };
}

const servers = [];
after(async () => {
  await Promise.all(servers.map((server) => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  })));
});

test('product validation rejects negative price and non-integer quantity', async () => {
  const endpoint = await startValidationServer(
    'post',
    '/products',
    createProductRules,
    validateProductRequest
  );
  servers.push(endpoint.server);

  const response = await fetch(endpoint.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Laptop',
      sku: 'LAP-001',
      price: -1,
      quantity: 1.5
    })
  });

  assert.equal(response.status, 422);
  const result = await response.json();
  assert.equal(result.success, false);
  assert.deepEqual(
    result.details.map(({ field }) => field),
    ['price', 'quantity']
  );
});

test('product ID validation rejects non-numeric IDs', async () => {
  const endpoint = await startValidationServer(
    'get',
    '/products/:id',
    productIdRules,
    validateProductRequest
  );
  servers.push(endpoint.server);

  const response = await fetch(endpoint.url.replace(':id', 'not-an-id'));
  assert.equal(response.status, 422);
});

test('user validation rejects role assignment in the create body', async () => {
  const endpoint = await startValidationServer(
    'post',
    '/users',
    createUserRules,
    validateUserRequest
  );
  servers.push(endpoint.server);

  const response = await fetch(endpoint.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Test User',
      email: 'test@example.com',
      password: 'password123',
      role: 'ADMIN'
    })
  });

  assert.equal(response.status, 422);
  const result = await response.json();
  assert.ok(result.details.some(({ field }) => field === 'role'));
});

test('task validation rejects empty titles and client-supplied ownership', async () => {
  const endpoint = await startValidationServer(
    'post',
    '/tasks',
    createTaskRules,
    validateTaskRequest
  );
  servers.push(endpoint.server);

  const response = await fetch(endpoint.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      title: '   ',
      created_by: 1,
      completed: true
    })
  });

  assert.equal(response.status, 422);
  const result = await response.json();
  assert.ok(result.details.some(({ field }) => field === 'title'));
  assert.ok(result.details.some(({ field }) => field === 'created_by'));
  assert.ok(result.details.some(({ field }) => field === 'completed'));
});

test('task completion validation requires a boolean', async () => {
  const endpoint = await startValidationServer(
    'patch',
    '/tasks/:id/completion',
    taskCompletionRules,
    validateTaskRequest
  );
  servers.push(endpoint.server);

  const response = await fetch(endpoint.url.replace(':id', '1'), {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ completed: 'yes' })
  });

  assert.equal(response.status, 422);
});

test('task completion validation accepts a boolean value', async () => {
  const endpoint = await startValidationServer(
    'patch',
    '/tasks/:id/completion',
    taskCompletionRules,
    validateTaskRequest
  );
  servers.push(endpoint.server);

  const response = await fetch(endpoint.url.replace(':id', '1'), {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ completed: false })
  });

  assert.equal(response.status, 200);
});

test('task assignment preserves large database IDs without numeric rounding', async () => {
  const endpoint = await startValidationServer(
    'patch',
    '/tasks/:id/assignment',
    taskAssignmentRules,
    validateTaskRequest
  );
  servers.push(endpoint.server);

  const response = await fetch(endpoint.url.replace(':id', '1'), {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ assignedTo: '9007199254740993' })
  });

  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.body.assignedTo, '9007199254740993');
});

test('task status validation rejects a client-supplied creator', async () => {
  const endpoint = await startValidationServer(
    'patch',
    '/tasks/:id/status',
    taskStatusRules,
    validateTaskRequest
  );
  servers.push(endpoint.server);

  const response = await fetch(endpoint.url.replace(':id', '1'), {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'DONE', created_by: 999 })
  });

  assert.equal(response.status, 422);
  const result = await response.json();
  assert.ok(result.details.some(({ field }) => field === 'created_by'));
});

test('role middleware allows admins and rejects ordinary users', () => {
  const middleware = requireRole('ADMIN');
  let nextCalled = false;
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  middleware({ user: { role: 'USER' } }, response, () => {
    nextCalled = true;
  });
  assert.equal(response.statusCode, 403);
  assert.equal(nextCalled, false);

  middleware({ user: { role: 'admin' } }, response, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

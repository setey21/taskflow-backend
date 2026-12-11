# TaskFlow Backend API

REST API built with Node.js, Express, PostgreSQL, bcrypt, and JWT.

## Requirements

- Node.js 18 or newer
- PostgreSQL (the current Neon database is supported)
- `psql` for applying SQL migrations

## Setup

1. Install packages:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env` and set `DATABASE_URL` and a private `JWT_SECRET` of at least 32 bytes. Keep `.env` out of source control.
3. This backend expects the existing TaskFlow PostgreSQL tables. Inspect the target schema before running any migration. The SQL files in `migrations/` are legacy setup migrations; do not replay them against a database where their tables or constraints already exist.
4. Start the server:

   ```sh
   npm run dev
   ```

   The default port is `5000`; set `PORT` to use another port.

## Administrator bootstrap

Public registration cannot set a role and new users receive the `USER` role. Create the first administrator through the protected bootstrap script, not through an API request:

1. Set `ADMIN_BOOTSTRAP_CONFIRM=YES`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_FULL_NAME` in the local environment.
2. Run `npm run bootstrap:admin`.
3. Remove the bootstrap variables from the environment after it succeeds.

The script hashes the password with bcrypt. It will not promote an existing non-admin account or change the password of an existing administrator. Do not commit administrator credentials.

## Authentication

Register or log in through `/api/v1/auth`. The existing login API returns `token` and `user` at the response root. Send protected requests with:

```http
Authorization: Bearer <JWT>
```

Product reads require any active authenticated user. Product writes and all user-management routes require an active `ADMIN`. Task and project routes enforce ownership and membership permissions in the backend. A global `ADMIN` does not bypass project access. New task creators are derived from the JWT-authenticated user, never from request data.

## API endpoints

`baseUrl` means `http://localhost:5000/api/v1`. The full endpoint reference,
including request shapes, permissions, filters, and response/error formats, is
in [docs/API.md](./docs/API.md).

### Product listing options

`GET /products` accepts `page` (default `1`), `limit` (default `20`, maximum `100`), `search` (matches name or SKU), `category`, `sortBy` (`name`, `sku`, `category`, `price`, `quantity`, or `createdAt`), and `order` (`asc` or `desc`).

Example:

```text
GET {{baseUrl}}/products?page=1&limit=10&search=laptop&category=Electronics&sortBy=price&order=asc
```

`GET /users` supports `page`, `limit`, and `search` (name or email).

`GET /tasks` supports pagination, search, status, priority, project, assignment,
completion, due-date, and sorting filters. An inaccessible or nonexistent task
returns the same `404` response.

### Request bodies

Create/update a product (`PUT` requires the same product fields):

```json
{
  "name": "Laptop",
  "sku": "LAP-001",
  "description": "Work laptop",
  "category": "Electronics",
  "price": 750,
  "quantity": 10
}
```

Set product or user status:

```json
{
  "isActive": false
}
```

Create a managed user:

```json
{
  "fullName": "Example User",
  "email": "user@example.com",
  "password": "a-strong-password"
}
```

Update a user:

```json
{
  "fullName": "Updated User",
  "email": "updated@example.com"
}
```

Change a user's role:

```json
{
  "role": "USER"
}
```

Product prices must be non-negative; quantity must be a non-negative integer. SKUs are unique case-insensitively. Soft-deactivated products remain available by ID for historical reference, but do not appear in the active-product list. User responses never include password hashes.

## Postman

Import `postman/TaskFlow-API.postman_collection.json`. Set collection variables:

- `baseUrl`: `http://localhost:5000/api/v1`
- `token`: token for a regular user
- `adminToken`: token for an administrator
- `userToken`: token for a regular user
- `productId` and `userId`: IDs returned by create requests

The collection has example requests for all routes. First create an administrator with the bootstrap procedure, then use the admin login request to save `adminToken`; use normal registration/login to save `userToken`. The collection sends only the selected token for each protected operation.

In Postman, choose **Body → raw → JSON** for requests with bodies. Enter URLs without trailing line breaks.

## Tests

Run database-independent validation and authorization unit tests:

```sh
npm test
```

Integration tests use a real PostgreSQL database and make real API requests. Configure `TEST_DATABASE_URL` to point to a dedicated test database, distinct from `DATABASE_URL`, with the complete existing TaskFlow schema. Do not point it at production. Then run:

```sh
npm run test:integration
```

The integration test checks that the two configured database URLs do not point to the same host and database. It creates uniquely named fixture records and removes them after the run. Never point `TEST_DATABASE_URL` at production. The integration suite is skipped with an explanatory message when `TEST_DATABASE_URL` is unset.

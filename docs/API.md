# TaskFlow API

Base URL: `http://localhost:5000/api/v1`

Unless stated otherwise, requests use JSON and successful responses use
`{ "success": true, "data": ... }`. Validation errors return `422`, missing or
inaccessible records return `404`, permission failures return `403`, and
unauthenticated requests return `401`. Error bodies use
`{ "success": false, "message": "...", "details"?: [...] }`.

Protected routes require `Authorization: Bearer <JWT>`. Global roles remain
`USER` and `ADMIN`; an `ADMIN` does not bypass project membership or task
ownership rules.

## Authentication

| Method and URL | Authentication / permission | Request | Success |
|---|---|---|---|
| `POST /auth/register` | Public | `{ "fullName": "...", "email": "...", "password": "..." }` | `201 { "message": "...", "user": ... }` |
| `POST /auth/login` | Public | `{ "email": "...", "password": "..." }` | `200 { "message": "...", "token": "...", "user": ... }` |
| `GET /auth/me` | JWT | None | `200 { "user": ... }` |

Auth responses retain the existing response shape for compatibility.

## Projects and membership

Project roles: `OWNER`, `MANAGER`, `MEMBER`, `VIEWER`. Project owners and
managers can edit project details; only owners can transfer ownership. Managers
can add/remove members but cannot add managers or owners, edit/remove
owner/manager members, or transfer ownership. Project owners can manage any
membership role.

| Method and URL | Permission | Request/query | Success |
|---|---|---|---|
| `GET /projects` | Any project member/owner; JWT | `page`, `limit` (max 100), `search` | Paginated projects |
| `POST /projects` | Any authenticated user becomes owner | `{ "name": "...", "description": null, "startDate": "YYYY-MM-DD", "dueDate": "YYYY-MM-DD" }` | `201` project |
| `GET /projects/:projectId` | Project member/owner | None | Project |
| `PUT /projects/:projectId` | `OWNER` or `MANAGER` | Project fields; `name` required | Updated project |
| `PATCH /projects/:projectId/archive` | `OWNER` | None | Archived project |
| `DELETE /projects/:projectId` | `OWNER` | None | Project deleted; project tasks are preserved with `projectId` set to null |
| `GET /projects/:projectId/members` | Project member/owner | None | Member list |
| `POST /projects/:projectId/members` | `OWNER` or `MANAGER` | `{ "userId": 123, "role": "MEMBER" }`; role may be `MANAGER`, `MEMBER`, or `VIEWER` | `201` member |
| `PATCH /projects/:projectId/members/:userId` | `OWNER` | `{ "role": "OWNER" }` or another project role | Updated member |
| `DELETE /projects/:projectId/members/:userId` | `OWNER` or `MANAGER`, with manager restrictions above | None | `{ "success": true, "message": "..." }` |

Project creation also creates the owner's membership row and activity event in
one transaction. Adding a member also creates an in-app notification.
Deleting a project is owner-only. It removes project memberships and
project-scoped labels, and preserves existing tasks by detaching their
`projectId`. Attachment/comment records attached to retained tasks are not
deleted by this project operation.

## Tasks

Task statuses are `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`, `CANCELLED`;
priorities are `LOW`, `MEDIUM`, `HIGH`, `URGENT`. A project `VIEWER` can read
tasks but cannot modify them. `MEMBER` can modify tasks they created or are
assigned to. Project owners/managers can modify project tasks. For personal
tasks, only the creator can delete; creator or assignee can edit. Task creator
is always taken from the JWT, never from request data. `completed` is kept
synchronized with `status = DONE`.

| Method and URL | Permission | Request/query | Success |
|---|---|---|---|
| `GET /tasks` | JWT; only accessible tasks | `page`, `limit` (max 100), `search`, `projectId`, `assignedTo`, `completed`, `status`, `priority`, `dueBefore`, `dueAfter`, `sortBy`, `order` | Paginated tasks |
| `POST /tasks` | JWT; if `projectId` is supplied, project task-creation permissions apply | `{ "title": "...", "description": "...", "projectId": 123, "status": "TODO", "priority": "MEDIUM", "dueDate": null, "position": 0 }` | `201` task |
| `GET /tasks/:id` | Task owner, assignee, or project member | None | Task |
| `PUT /tasks/:id` | Task edit permission | Any of `{ "title", "description", "priority", "dueDate", "position" }` | Updated task |
| `PATCH /tasks/:id/status` | Task edit permission | `{ "status": "IN_PROGRESS" }` | Updated task; activity and notifications recorded |
| `PATCH /tasks/:id/completion` | Task edit permission (legacy-compatible) | `{ "completed": true }` | Updated task; completion and status stay synchronized |
| `PATCH /tasks/:id/assignment` | Project `OWNER` or `MANAGER` | `{ "assignedTo": 123 }` or `{ "assignedTo": null }` | Updated task; assignee must be a project member |
| `PATCH /tasks/:id/priority` | Task edit permission | `{ "priority": "HIGH" }` | Updated task |
| `PATCH /tasks/:id/due-date` | Task edit permission | `{ "dueDate": "YYYY-MM-DD" }` or `{ "dueDate": null }` | Updated task |
| `DELETE /tasks/:id` | Project `OWNER`/`MANAGER`, or personal task creator | None | `{ "success": true, "message": "..." }` |

List sorting accepts `createdAt`, `updatedAt`, `dueDate`, `title`, `priority`,
`status`, or `position`; `order` is `asc` or `desc`. Unowned historical tasks
are preserved in PostgreSQL but remain inaccessible until an owner is
deliberately established.

## Comments

Task readers may list comments. Non-viewer project members may add comments.
Authors may edit/delete their own comments; project owners/managers may also
moderate them. Archived project tasks are read-only.

| Method and URL | Request/query | Success |
|---|---|---|
| `GET /tasks/:id/comments` | `page`, `limit` (max 100) | Paginated comments |
| `POST /tasks/:id/comments` | `{ "content": "..." }` | `201` comment |
| `PUT /tasks/:id/comments/:commentId` | `{ "content": "..." }` | Updated comment |
| `DELETE /tasks/:id/comments/:commentId` | None | Success message |

## Labels

Labels are project-scoped. Owners/managers create, update, and delete labels.
Project members can list labels and add/remove labels on accessible, non-archived
project tasks. A label must belong to the same project as its task.

| Method and URL | Request | Success |
|---|---|---|
| `GET /projects/:projectId/labels` | None | Label list |
| `POST /projects/:projectId/labels` | `{ "name": "Bug", "color": "#EF4444" }` | `201` label |
| `PUT /projects/:projectId/labels/:labelId` | `{ "name": "Bug", "color": "#EF4444" }` | Updated label |
| `DELETE /projects/:projectId/labels/:labelId` | None | Success message |
| `GET /tasks/:id/labels` | None | Labels assigned to task |
| `POST /tasks/:id/labels` | `{ "labelId": 123 }` | Updated task label list |
| `DELETE /tasks/:id/labels/:labelId` | None | Success message |

## Attachments

| Method and URL | Permission | Request | Success |
|---|---|---|---|
| `GET /tasks/:id/attachments` | Task reader | None | Attachment metadata list |
| `POST /tasks/:id/attachments` | Task editor; multipart field `file` | One file, up to 10 MiB | `201` attachment metadata |
| `GET /tasks/:id/attachments/:attachmentId` | Task reader | None | File download |
| `DELETE /tasks/:id/attachments/:attachmentId` | Uploader or project owner/manager | None | Success message |

Only PDF, JPEG, PNG, WebP, and plain-text files are accepted. Content signatures
are checked for binary formats, and files use server-generated UUID storage
names. Files are stored locally under `storage/attachments` by default; set
`ATTACHMENT_STORAGE_DIR` to a persistent private directory in deployment. Do
not expose this directory as a static public folder.

## Notifications and analytics

| Method and URL | Permission | Request/query | Success |
|---|---|---|---|
| `GET /notifications` | JWT; only the current user's notifications | `page`, `limit`, `unreadOnly=true\|false` | Paginated notifications |
| `PATCH /notifications/:id/read` | JWT; only the current user's notification | None | Updated notification |
| `PATCH /notifications/read-all` | JWT; only the current user's notifications | None | `{ "updated": number }` |
| `GET /analytics/dashboard` | JWT; aggregates only accessible projects/tasks | None | Totals, task counts by status/priority, recent tasks, deadlines, recent activity |
| `GET /analytics/activity` | JWT | `page`, `limit` (max 100) | Paginated activity visible to the authenticated user |

Project membership changes, task assignment, and task status changes create
notifications. Task/project changes and task comments/attachments are recorded
in the existing `activity_logs` table. Analytics are PostgreSQL aggregates, not
fixture or placeholder values.

## Existing products and user administration

Product routes require a valid JWT for reads and writes. Any active authenticated user
can create, update, deactivate, or change the status of products:

| Method and URL | Request/query | Success |
|---|---|---|
| `GET /products` | `page`, `limit`, `search`, `category`, `sortBy`, `order` | Paginated active products |
| `GET /products/:id` | None | Product |
| `POST /products` | `{ "name": "...", "sku": "...", "description": null, "category": "...", "price": 0, "quantity": 0 }` | `201` product |
| `PUT /products/:id` | Same product fields | Updated product |
| `PATCH /products/:id/status` | `{ "isActive": false }` | Updated product |
| `DELETE /products/:id` | None | Soft-deactivation success |

User-management routes require `ADMIN`:

| Method and URL | Request/query | Success |
|---|---|---|
| `GET /users` | `page`, `limit`, `search` | Paginated users |
| `POST /users` | `{ "fullName": "...", "email": "...", "password": "..." }` | `201` user |
| `GET /users/:id` | None | User |
| `PUT /users/:id` | `{ "fullName": "...", "email": "..." }` | Updated user |
| `PATCH /users/:id/role` | `{ "role": "USER" }` or `{ "role": "ADMIN" }` | Updated user |
| `PATCH /users/:id/status` | `{ "isActive": false }` | Updated user |
| `DELETE /users/:id` | None | Soft-deactivation success |

`GET /health` is public and reports API/database health.

## Database and migration note

This implementation uses the existing `users`, `products`, `projects`,
`project_members`, `tasks`, `task_comments`, `labels`, `task_labels`,
`task_attachments`, `activity_logs`, and `notifications` tables. No tables were
created, dropped, or altered for this implementation, and no migration was
executed. In particular, historical tasks with no owner remain unassigned and
are not exposed to arbitrary users. Inspect the target database before running
any legacy migration scripts; do not replay them against a database where the
tables/constraints already exist.

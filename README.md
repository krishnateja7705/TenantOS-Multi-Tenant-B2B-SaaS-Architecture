# TenantOS

**Multi-Tenant B2B SaaS Architecture** — Infotact Solutions web-development internship.

TenantOS provides a shared application for multiple organizations with tenant-scoped APIs, organization membership, role-based permissions, departments, employees, projects and task management. It runs locally using a real PostgreSQL database.

## Run locally (existing Windows setup)

This update uses the original seven-table Prisma schema and existing dependency locks.
Do not replace the working `backend/.env`, reset PostgreSQL or delete the Git repository.

1. Stop the running backend and frontend terminals.
2. Merge these source files into the existing TenantOS root (keep `.git`, `.env` and installed dependencies).
3. Start the backend in VS Code CMD:
   ```cmd
   cd /d "%USERPROFILE%\TenantOS\backend"
   npm run dev
   ```
4. In a second CMD:
   ```cmd
   cd /d "%USERPROFILE%\TenantOS\frontend"
   npm run dev
   ```
5. Open http://localhost:5173. API health: http://127.0.0.1:5000/api/health.

If dependencies are missing, run `npm ci` in each directory. On a new database only, configure `backend/.env` from `.env.example` using a real database URL and random JWT secret, then run `npx prisma validate`, `npx prisma db push` and `npx prisma generate` in the backend. Existing initialized databases do not need a schema change.

## Mid-review demonstration

Sign in with your existing organization administrator or register an organization in the browser.
To create two fictional workspaces with data and a platform administrator, run this **once** in a separate backend terminal:

```cmd
npm run seed:demo
```

It adds new isolated demo records (does not overwrite existing accounts), prints five randomly generated local demo credentials, and creates projects and tasks for both organizations. Keep those credentials private. Every run creates another unique demo set.

1. Log in as the first tenant admin; show dashboard, team, projects and task board.
2. Create a department, employee, project and assigned task.
3. Sign out and log in as the employee; update the assigned task status. Refresh to demonstrate persistence.
4. Log in as the second tenant admin; show that their workspace contains different records.
5. Log in as the platform admin; show organization status management. If demonstrating suspension, reactivate the tenant afterward.
6. Show the automated API security checks below.

## Automated integration tests

With the backend running and the same database configuration, open another backend CMD terminal:

```cmd
npm test
```

The script creates uniquely named disposable test organizations and users, tests authentication, authorization, data isolation, management workflows and persistence, and removes only its own test fixtures. Use a development database, never production. Tests are synchronous and sequential. Expected: **56 API checks passed.**

Frontend verification:

```cmd
npm run lint
npm run build
```

## Role permissions

| Capability | Super Admin | Tenant Admin | Employee |
|---|---|---|---|
| View platform tenant list and change status | Yes | No | No |
| Company-specific dashboard | No | Yes | Assigned work only |
| Department management | No | Yes | No |
| Employee management | No | Yes | No |
| Projects | No | Manage | Read assigned projects |
| Tasks | No | Manage | Read and change status of assigned tasks |
| Tenant audit log | No | Yes | No |

Role checks are enforced by the server. Every tenant-scoped query uses the authenticated membership's organization ID; user requests cannot select another tenant implicitly. Composite foreign keys also restrict cross-tenant task/project, task/assignee and employee/department relationships. Passwords are hashed with bcrypt; JWTs are verified on protected requests and membership/organization status is checked against the database. Public authentication requests have a simple in-memory rate limit.

## API summary

All workspace endpoints require a Bearer token; permissions depend on the role.

| Endpoint | Methods |
|---|---|
| /api/health | GET |
| /api/auth/register, /api/auth/login | POST |
| /api/auth/me | GET |
| /api/workspace/dashboard | GET |
| /api/workspace/organizations | GET |
| /api/workspace/organizations/:id | PATCH |
| /api/workspace/departments | GET, POST |
| /api/workspace/departments/:id | PATCH, DELETE |
| /api/workspace/members | GET, POST |
| /api/workspace/members/:id | PATCH (designation, department, active status) |
| /api/workspace/projects | GET, POST |
| /api/workspace/projects/:id | GET, PATCH, DELETE |
| /api/workspace/tasks | GET, POST |
| /api/workspace/tasks/:id | GET, PATCH, DELETE |
| /api/workspace/audit | GET |

Department and project deletion is restricted when referenced by other records. Employee access is deactivated rather than erasing its historical assignments/activity. New employee emails must be unused; inviting existing accounts into additional organizations is not included. Browser session tokens use sessionStorage; no production hosting is configured.

## Project scope and status

React + Vite, Node.js + Express, PostgreSQL, Prisma 7, JWT, bcrypt, Zod, Helmet, CORS, Git and GitHub. The UI uses real API data and supports desktop and mobile layouts. There is no AI/ML, payment gateway or AWS deployment. The application is a local internship prototype, not a fully hardened production SaaS. The business modules and implementation stack are project design choices based on the broad assignment letter.

See TEST_RESULTS.md for verified checks and limitations, and DEVELOPMENT_LOG.md for the project history.

**Developer:** Krishna Teja Veepuru.

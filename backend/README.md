# Approval Flow API

NestJS API for authentication, approval requests, configurable rules, signatures, notifications, attachments, and escalation jobs. PostgreSQL stores application data; Redis backs background jobs.

## Run everything with Docker

Set `POSTGRES_PASSWORD` and a `JWT_SECRET` of at least 32 characters in the root `.env`, then from the repository root:

```bash
docker compose up -d --build
```

Open `http://localhost`. Migrations run on start, and an empty database gets the demo users (PIN `123456`). Set `SEED_DEMO_DATA=false` to skip them. If a port is taken, override `FRONTEND_HOST_PORT`, `BACKEND_HOST_PORT`, `POSTGRES_HOST_PORT` or `REDIS_HOST_PORT`.

## Local development

1. From the repository root, copy `.env.example` to `.env`. Set a real `POSTGRES_PASSWORD` and a `JWT_SECRET` of at least 32 characters.
2. Start the local infrastructure with `docker compose up -d postgres redis`.
3. Create `backend/.env` with values matching the root `.env`:

   ```dotenv
   DATABASE_URL=postgresql://admin:<POSTGRES_PASSWORD>@localhost:5433/approvals?schema=public
   JWT_SECRET=<same-secret-as-root-env>
   REDIS_HOST=localhost
   REDIS_PORT=6379
   FRONTEND_URL=http://localhost:5173
   ```

   If you change the database user or host port in the root `.env`, update `DATABASE_URL` too. Keep real secrets out of Git.
4. From `backend/`, run:

   ```bash
   npm ci
   npx prisma generate
   npx prisma migrate deploy
   npm run start:dev
   ```

The API listens on `http://localhost:3000`. The frontend has separate setup instructions in [`../frontend/README.md`](../frontend/README.md).

## Checks

Run `npm test` for unit tests, `npm run lint` for linting, and `npm run build` for a production build. End-to-end tests use `npm run test:e2e`; they need PostgreSQL, Redis, and a migrated `approvals_test` database. When `DATABASE_URL` names the local `approvals` database, the approval-flow e2e tests redirect to `approvals_test` before initializing the app. Never point these tests at a database containing valuable data.

## Deployment notes

- Supply `DATABASE_URL`, `JWT_SECRET`, and Redis connectivity through the deployment environment; never commit `.env` files.
- The backend image applies pending Prisma migrations before starting.
- Uploaded files live in the `uploads` volume; include it in backups together with the database.
- The stack listens on `127.0.0.1` unless `FRONTEND_BIND` says otherwise.
- `SEED_DEMO_DATA` creates accounts with a public PIN, only when the database has no users yet. Disable it anywhere real data is stored.
- `TRUST_PROXY` is the number of reverse proxies in front of the API. Raise it if you add a TLS proxy.
- Serve the app over HTTPS in public deployments.

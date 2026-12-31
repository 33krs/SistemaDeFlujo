# Approval Flow API

NestJS API for authentication, approval requests, configurable rules, signatures, notifications, attachments, and escalation jobs. PostgreSQL stores application data; Redis backs background jobs.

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
   npm ci --legacy-peer-deps
   npx prisma generate
   npx prisma migrate deploy
   npm run start:dev
   ```

The API listens on `http://localhost:3000`. The frontend has separate setup instructions in [`../frontend/README.md`](../frontend/README.md).

## Checks

Run `npm test` for unit tests, `npm run lint` for linting, and `npm run build` for a production build. End-to-end tests use `npm run test:e2e`; they need PostgreSQL, Redis, and a migrated `approvals_test` database. When `DATABASE_URL` names the local `approvals` database, the approval-flow e2e tests redirect to `approvals_test` before initializing the app. Never point these tests at a database containing valuable data.

## Deployment notes

- Supply `DATABASE_URL`, `JWT_SECRET`, and Redis connectivity through the deployment environment; never commit `.env` files.
- Apply Prisma migrations before starting the API. The current Dockerfile does not run migrations automatically.
- The current dependency set requires `--legacy-peer-deps` with `npm ci` because `@nestjs/throttler@6.5.0` does not declare Nest 12 compatibility. The Dockerfile still uses plain `npm install`; a full `docker compose up --build` deployment is not verified.
- `prisma/seed.ts` contains demo users and a known demo PIN, but its configured `tsx` runner is not declared as a dependency. Do not rely on demo credentials for deployment.

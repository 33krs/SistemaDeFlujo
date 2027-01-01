# Approval Flow Frontend

React application for signing in, viewing requests, building approval rules, and managing users. It calls the NestJS API; start the API first using [`../backend/README.md`](../backend/README.md).

## Local development

From `frontend/`:

```bash
npm ci
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`. `VITE_API_URL` in `.env` selects the API base URL and defaults to `http://localhost:3000`. Vite embeds this value in the frontend build, so set it before building for another environment.

## Checks

Run `npm test` for the frontend authentication-flow tests, `npm run lint` for linting, and `npm run build` for type checking and a production bundle. The authentication tests use mocked API responses; they do not replace the backend e2e suite.

## Deployment notes

The frontend Dockerfile builds static files and serves them with Nginx. Set the correct API URL during the build, and deploy the API with its database, Redis, migrations, and secrets configured. The current Docker Compose stack has not been validated as a complete production deployment.

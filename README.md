# Flow — approval workflows

Expense reports and vacation requests that travel through the right approvers, with a PIN signature at each step.

**Live demo:** not published yet.

| Sign in with one click | Company overview | Approval inbox |
|---|---|---|
| ![Login](docs/screenshots/login.png) | ![Dashboard](docs/screenshots/dashboard.png) | ![Approval](docs/screenshots/approval.png) |

## The problem

Approvals over email get lost, nobody knows who has to act next, and there is no record of who approved what. Flow builds the approval chain from configurable rules, shows each person only what is waiting on them, and records every signature.

## What it does

- Builds the approval chain per request from rules such as "expenses over 50,000 also need management".
- Never routes a request to its own requester; management takes the step when nobody else can.
- Escalates a step left unsigned for 72 hours, so management can unblock it.
- Limits requests and receipts to the people involved and company-wide roles.
- Produces sample SII purchase-ledger and Previred vacation files. They are not validated against either service.

## Run it

Requires Docker. Create a `.env` file in the repository root with `POSTGRES_PASSWORD` and a `JWT_SECRET` of at least 32 characters, then:

```bash
docker compose up -d --build
```

Open `http://localhost`. It only listens on this machine; set `FRONTEND_BIND=0.0.0.0` to expose it, after deciding whether the demo accounts should exist.

Every demo account uses PIN `123456`:

| Account | Role |
|---|---|
| `colaborador@empresa.com` | Employee who creates requests |
| `jefatura@empresa.com` | Department lead, first approval |
| `gerencia@empresa.com` | Management |
| `finanzas@empresa.com` | Finance |
| `rrhh@empresa.com` | Human resources |

Set `DEMO_MODE=true` for a public demo: one-click access, read-only user management and a nightly wipe of **all data**. Set `SEED_DEMO_DATA=false` anywhere real data is stored: an empty database is otherwise filled with public-PIN accounts.

## Architecture

```mermaid
flowchart LR
  Browser --> Nginx["Nginx: React app"]
  Nginx -- /api --> API["NestJS API"]
  API --> Postgres[(PostgreSQL)]
  API --> Redis[(Redis: BullMQ)]
  Redis -- "72 h timer" --> API
```

## Technical decisions

- **One rule for who can sign.** `signingDenial` drives both the API check and the buttons each user sees, so they cannot disagree.
- **Signing is transactional.** The step is claimed with a conditional update, so two simultaneous clicks record one signature.
- **The server decides what matters.** Vacation days come from the dates, never from the client.
- **Signatures are not sessions.** They use a key derived separately and never leave the API.
- **Same origin.** Nginx proxies `/api`, so there is no cross-origin setup to get wrong.

## Tests

| Command | Runs in | Covers |
|---|---|---|
| `npm test` | `backend/`, `frontend/` | Unit and component tests |
| `npm run test:e2e` | `backend/` | API against real PostgreSQL and Redis |
| `npm run test:e2e` | `frontend/` | A full approval in a real browser, against a running stack |

See [`backend/README.md`](backend/README.md) and [`frontend/README.md`](frontend/README.md) for local development.

# Portfolio readiness

Objective: anyone can open the app, sign in with a demo user and complete an approval end to end. Branches: one per phase, stacked, starting at `chore/phase-0-clean-base`.
Delivery: `ask-on-risk`, no push without confirmation. Test runner: `npx vitest run` in `backend/` and `frontend/`; backend e2e against throwaway Postgres and Redis containers.

## Specs

- **S1** Clean base: "Pasar a LF los 13 archivos con ruido de finales de línea, agregar `.gitattributes` e ignorar `.atl/` y `.codegraph/`." and "Commitear los tests y READMEs que están pendientes."
- **S2** Vacations: "el formulario envía un monto, nunca días ni fechas. Las reglas por días no se activan y la exportación sale con 00 días." Assumption: the server derives `days` from `startDate`/`endDate` counting Monday to Friday; holidays are not considered.
- **S3** Escalation: "a las 72 horas el paso queda `escalated` y ya nadie puede firmarlo ni rechazarlo. Gerencia debe poder resolverlo." Assumption: the original approver keeps the ability to resolve it.
- **S4** Self-approval: "una jefatura puede aprobar su propia solicitud. Propuesta: que ese paso pase a gerencia." Assumption: the step moves to gerencia when the requester is its only eligible approver; creation is refused when gerencia has no other approver either.
- **S5** Atomic signing: "usar una transacción para que dos clics simultáneos no firmen dos veces."
- **S6** Visibility: "hoy cualquier usuario autenticado ve todas las solicitudes y descarga todos los adjuntos. Limitarlo a solicitante, aprobadores y roles globales." Assumption: global roles are gerencia, finanzas and rrhh.
- **S7** Signature token: "dura 10 años, la API lo devuelve y también sirve como sesión. Separarlo del login y no exponerlo."
- **S8** One command: "Actualizar `@nestjs/throttler` a 6.8", "migraciones al iniciar, volumen para adjuntos, `.dockerignore` y CORS con el puerto real", "Declarar `tsx`". Done when "un clon limpio con `docker compose up` permite entrar y aprobar una solicitud."
- **S9** CI: "GitHub Actions con lint, tipos, tests unitarios y e2e sobre Postgres y Redis."
- **S10** Employee role: "Rol `colaborador`: hoy los cuatro roles son de aprobación y no existe el empleado común."
- **S11** Approval inbox: "Bandeja \"Pendientes de mi aprobación\", con botones de firma solo para quien puede firmar."
- **S12** Readable detail: "Detalle legible en lugar del JSON crudo que muestra el dashboard."
- **S13** Browser test: "Un test de Playwright que recorra el flujo completo."
- **S14** Demo: "Sitio público con HTTPS, acceso demo por rol en un clic, datos que se restauran cada noche y gestión de usuarios bloqueada."
- **S15** Presentation: "README en la raíz: problema, capturas, diagrama, decisiones técnicas y enlace a la demo."

- **S16** Found while implementing: a wrong PIN while signing answered 401 and the web app ended the session. It answers 403 now.
- **S17** Found by verification: default ports exposed public-PIN accounts; demo sessions broke after a reset; the reset could fail under load or on an undeletable file; escalation used two writes; uploads stayed on disk after a refusal and parallel PIN guesses passed the lockout (both predate this work).
- **S18** Found by native review: startup waited for Redis; a failed demo reset was silent; a container restart recreated demo accounts and the demo rule; a queue outage failed or hung signing and creating after the data was saved; no frontend test for the vacation payload or escalated-step buttons.
- **S19** Signing dialog: remove the claim "Esta acción tiene validez legal"; the demo cannot promise it.

Out of scope: "Multiempresa, app móvil e integración real con SII o Previred. Las exportaciones se rotulan como ejemplo."

## Tasks

| ID | Specs | Route | Status | Commit / evidence |
|----|-------|-------|--------|-------------------|
| T1 | S1 | inline | done | 491be6e, 147ef60, 6602167; review: medium, not due |
| T2 | S2 | inline | done | dc31299; RED 5 e2e, GREEN |
| T3 | S3 | inline | done | 3f3a72a; RED 3 e2e, GREEN |
| T4 | S4 | inline | done | dc31299, 3f3a72a; RED 2 e2e, GREEN |
| T5 | S5 | inline | done | 3f3a72a; RED 1 e2e, GREEN |
| T6 | S6 | inline | done | 870934c; RED 2 e2e, GREEN |
| T7 | S7 | inline | done | 8cac140, 870934c; RED 2 e2e, GREEN |
| T8 | S8 | inline | done | 8c41a9d, 7c795a2; clean clone: compose up, 2MB upload, two signatures, approved |
| T9 | S9 | inline | done | ea91093; every step replayed locally on a fresh clone and database; passed on GitHub in PR #1 |
| T10 | S10 | inline | done | ee6b8c9 |
| T11 | S11 | inline | done | ee6b8c9, 46cb5db |
| T12 | S12 | inline | done | 46cb5db |
| T13 | S13 | inline | done | 685d264; passes on a clean compose stack |
| T14 | S14 | inline | partial: demo mode done, public HTTPS site postponed by the user (L12) | 4d04cf9; reset verified on a throwaway stack |
| T15 | S15 | inline | partial: demo link waits for T14 | 4e8fd98 |
| T16 | S17 | inline | done | 72e077c; RED 3 e2e, GREEN |
| T17 | S18 | inline | done | fd7a99c, f85c028, 4fe65ba; RED 8 unit, GREEN |
| T18 | S19 | inline | done | 7ee8221; RED 1 frontend test, GREEN 11/11, lint (warnings only), build |

## Log

- L1 (2026-12-31) "el objetivo es que quede funcional y que se pueda usar, para poder tenerlo como proyecto insignia de portafolio o CV"
- L2 (2026-12-31) "Start the plan". The reviewed plan was not edited by the user.
- L3 (2026-12-31) Phase 1 verified: 99 unit, 23 backend e2e, 2 frontend tests, type checks. The vacation form and escalated-step buttons were not checked in a browser yet. E2E suites collided on a shared database when run in parallel; they now run one file at a time. Risk: item 1, 3, 4. Native review of 6602167..phase-1 is due and awaits consent.
- L4 (2026-12-31) Follow-up outside the plan: `verifyPin` counts failed attempts with a read-then-write, so parallel guesses can exceed the 5-attempt lockout.
- L5 (2026-12-31) Phase 2 verified: 106 unit, 28 backend e2e, lint, type check. A signature token was accepted as a session with no identity, which made `/requests/mine` return every request. Risk: item 2.
- L6 (2026-12-31) Phase 5 verified: 106 unit, 35 backend e2e, 6 frontend, 1 browser test. Risk: item 3 (PIN failures on signing answer 403, role list extended).
- L7 (2026-12-31) Phase 6 verified: 111 unit, 35 backend e2e, 8 frontend; on a compose stack in demo mode user creation answered 403 and a forced reset restored the demo data. Risk: item 1 (nightly wipe), 2, 5.
- L8 (2026-12-31) Independent verifier over 56c54ca..6ad4b45: no authorization bypass, leak or double sign; demo and default-config defects fixed in 72e077c. Recheck: 115 unit, 38 backend e2e, 8 frontend, browser test on a clean compose stack, 10 resets under concurrent writes. Open by choice: demo visitors can still edit rules. TRUST_PROXY needs 2 behind a TLS proxy.
- L9 (2026-12-31) Native review of 6602167..fix/phase-2-security: high, consent `granted`, approved and acknowledged (review-cd9bdbeaff05947c). Advisory notes: non-atomic escalation (R3-001, R4-001) already fixed in 72e077c; R3-002 (custom approver role cannot see its request) is not reachable because rules only accept APPROVER_ROLES; open: R4-002 a queue failure after a committed signature returns an error and leaves the next step without timer or notification (predates this work), R3-003 no frontend test for the vacation payload or the buttons on escalated steps.
- L10 (2026-12-31) Native review of phases 3-6 and verification fixes (base 74abf56 and earlier): high, consent `granted`, approved and acknowledged (review-fffba5a138ad24a0), eight advisory notes, all addressed with the two open ones from L9. Checks: 124 unit, 39 backend e2e (each suite also alone on an empty database), 10 frontend, browser test on a clean compose stack; a restart kept a deactivated rule; with Redis stopped, signing and creating answered 201 in about 3 s (before: no answer in 90 s); the old build did not listen without Redis. Not checked: whether a timer queued during an outage is scheduled once Redis returns. Kept by design: a fresh empty database gets public-PIN demo accounts, listening on localhost only.
- L11 (2026-12-31) Native review of the fix commits: high, consent `granted`, approved and acknowledged (review-39ae5f1c46ca0dc5). R3-001 does not apply (`fileParallelism: false`). Open: R4-001 a restart during a Redis outage loses the pending escalation timer and nothing reschedules it (the gap predates this work; comment corrected); R4-002 signing a step with a successor can take about 6 s during an outage, because the 3 s limit is per queue call.
- L12 (2026-12-31) "todavia no lo quiero publicar". The public demo site is postponed; no hosting is chosen and nothing is pushed. Next step when the user resumes it: T14.
- L13 (2026-12-31) "si, hazlo" and "Un solo PR": push `fix/verification-findings` to `origin` and open one pull request into `main` (delivery `single-pr`, accepted size exception). The public demo stays unpublished and the phase branches stay local.
- L14 (2026-12-31) PR #1 (https://github.com/33krs/SistemaDeFlujo/pull/1) opened at ba0f3c1: CI passed on its first GitHub run (backend lint, types, unit, e2e, build; frontend lint, tests, build). The Playwright test does not run in CI. The PR is mergeable; merging is the user's decision.
- L15 (2026-12-31) "si, sacalo y haz eso": remove the legal validity text, push it with the log notes to `fix/verification-findings`, and merge PR #1 into `main` with a merge commit if CI passes.

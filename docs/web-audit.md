# Web audit — December 2026

Audit of the `web` branch (same commit as `dev`, `5083e82`) after the merges of `dev2`.

## Method

1. Rebuilt the expected state of `apps/web/src` from every web delivery (registrations, import, categories, draws and series, login, tablets, control desk, tournament steps, schedule settings, schedule, public pages) and compared it file by file with `web`.
2. Ran `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run build`.
3. Opened every tournament page in mock mode (`npm run dev:mock`) for both demo tournaments, and ran the draw, series, distribution, schedule and public flows in a browser.
4. Compared the routes the web app calls with the routes the backend serves (`apps/api` controllers) and with `contracts/openapi.yaml`.

## Result

**No web code was lost in the merges.** Every file and feature delivered up to the schedule is on `web`, and the checks pass. Only the public pages (#109) were missing: they had never been pushed.

What looked lost had three causes:

| Symptom | Cause | Fix in this branch |
|---|---|---|
| "Split into series" never shows | The only demo event with enough players (Simple Homme, Open de Papeete) starts with a **published** draw, and a published event cannot be split | New demo tournament "Championnat de Polynésie" in preparation: 12 players in Simple Homme, small Cadet and Minime events, Simple Dame, no draw |
| Players cannot be moved | Same event: a published draw locks its registrations | Same new demo tournament |
| Series or moves vanish after a reload | Mock data lived in memory only: every reload reset it | Mock data is now saved in the browser (kept across reloads and tabs), with **Reset the demo data** in the sidebar |
| "Split into series" fails with the real API | `POST /events/{id}/series` is not implemented by the backend | Backend issue (see below) |

## Restored or added in this branch

- Public live page and venue screen (#109), with `GET /tournaments/{id}/entries` added to the contract.
- Preparation demo tournament (series, distribution, small events).
- Demo data kept across reloads and tabs, with a reset.

## Web features that need the backend

The web app is ready, but these calls are not served by the backend yet:

| Feature | Missing on the backend |
|---|---|
| Split an event into level series | `POST /events/{eventId}/series`, `Event.parentEventId` |
| Third place match option | `Event.thirdPlaceMatch` (create, update, response, match generation) |
| Club logo | `PUT` / `DELETE /clubs/{clubId}/logo` |
| Public pages: names on matches | `GET /tournaments/{tournamentId}/entries` |
| Public pages: visibility | Hiding planned times and draws from anonymous requests (`publicVisibility`) |

The contract still marks `POST /tournaments/{id}/registrations/import` as planned although the backend serves it: remove its `x-status: planned` once the request and response are checked against the contract.

## Backend features without a web screen yet

| Backend route | Web screen to build |
|---|---|
| `GET /events/{eventId}/draw/standings` | Pool standings in the admin (#97) and on the public pages (#110) |
| `POST /matches/{matchId}/score-corrections` | Correct the score of a finished match from the control desk |
| `Draw.randomSeed` | Show the seed of a draw, run the same draw again |

## Remaining web issues

| Issue | State |
|---|---|
| #110 Public: draws and progress | To do: pools with standings, bracket with results (uses the standings route) |
| #97 Draws and pools view | Draw display done; standings and bracket progress to do |
| Score corrections in the control desk | New issue |
| Live updates (WebSocket, #108) | The pages poll every 5 s until the backend pushes updates |
| Phase 2 (teams: #118, #119, #123) and phase 3 (#126, #129, #131) | Not started |

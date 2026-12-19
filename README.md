# Enterprise Integration Hub Web

Angular 22 + Angular Material front end for the [Enterprise Integration Hub](https://github.com/guilleazofeifa/enterprise_integration_hub).
It signs in with Entra ID (MSAL) and calls the hub's REST APIs. What each role sees follows the hub's `RolePolicy`:
Administrator and Operator read and write, Viewer reads, Auditor has no order or customer access.

## Run it
1. Start the hub: `docker compose up --build -d` in the hub repo (APIs on 8101 orders, 8102 customers, 8103 query, 8105 ERP mock).
2. `npm install` then `npm start`, and open http://localhost:4200.

Service URLs and the Entra ids are in `src/app/core/config.ts`.

**Known requirement:** the browser calls the APIs directly, so they must allow CORS from `http://localhost:4200`.
The hub only enables that in Development (and the compose file runs Production), and the ERP mock has no CORS at all; see the hub PR that fixes it.

## Scripts
`npm start` (dev server) · `npm run build` · `npm test` (Vitest)

## Phases
1. Shell, sign-in, role-based menu (done) · 2. Customers (done) · 3. Orders (done) · 4. Dashboard (done) · 5. ERP faults and ops links · 6. Docker · 7. Polish

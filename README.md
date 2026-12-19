# Enterprise Integration Hub Web

Angular 22 + Angular Material front end for the [Enterprise Integration Hub](https://github.com/guilleazofeifa/enterprise_integration_hub).
It signs in with Entra ID (MSAL) and calls the hub's REST APIs. What each role sees follows the hub's `RolePolicy`:
Administrator and Operator read and write, Viewer reads, Auditor has no order or customer access.

## Run it
1. Start the hub: `docker compose up --build -d` in the hub repo (APIs on 8101 orders, 8102 customers, 8103 query, 8105 ERP mock).
2. `npm install` then `npm start`, and open http://localhost:4200.

Service URLs and the Entra ids are in `src/app/core/config.ts`.

## Run it in Docker
Instead of `npm start`, build and serve the app with nginx:

```
docker compose up --build -d
```

It is its own compose project: the browser (not the container) calls the hub, so the hub's compose can run independently.
It is published on http://localhost:4200 (container port 8080) on purpose: that is the origin of the Entra redirect URI and of the hub's
default `WEB_ORIGIN` for CORS, so nothing needs to change. Stop any `npm start` first, since both want that port.
The service URLs are compiled into the bundle (`src/app/core/config.ts`), so they point at the hub's ports on localhost; serving the app from
another address means changing `redirectUri` and the Entra registration, and starting the hub with `WEB_ORIGIN` set to that address.
The image is two stages (Node 24 build, then `nginx-unprivileged`). nginx answers every route with `index.html` so deep links work,
but a missing file (a path with an extension) is a 404; only the hashed bundles are cached for a year.

**Known requirement:** the browser calls the APIs directly, so they must allow CORS from `http://localhost:4200`.
The hub only enables that in Development (and the compose file runs Production), and the ERP mock has no CORS at all; see the hub PR that fixes it.

## Scripts
`npm start` (dev server) · `npm run build` · `npm test` (Vitest)

## Phases
1. Shell, sign-in, role-based menu (done) · 2. Customers (done) · 3. Orders (done) · 4. Dashboard (done) · 5. ERP faults and ops links (done) · 6. Docker (done) · 7. Polish

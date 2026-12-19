# Plan: enterprise-integration-hub-web

## Contexto
El hub ([enterprise_integration_hub](https://github.com/guilleazofeifa/enterprise_integration_hub)) expone APIs REST separadas (Order, Customer, Query, ERP mock), pero su única UI, `src/frontend/hub-web`, es un scaffold que solo llama `/whoami`. Este repo es una app web completa que usa todas las funcionalidades del hub.

Decisiones: Angular más reciente (22.x), Angular Material, login con Entra ID (MSAL).

## Funcionalidades a cubrir
| Pantalla | API (puerto docker-compose) | Notas |
|---|---|---|
| Dashboard | Query `GET /query/summary` (8103) | requiere scopes orders.read + customers.read |
| Órdenes: lista/buscar | Query `GET /query/orders?status&customerId&limit` (8103) | status Pending/Completed/Failed, limit 1–200 |
| Orden: crear / detalle / editar | Order `POST/GET/PUT /orders` (8101) | GET y list exigen `customerId`; PUT con status/amount; 409 si terminal o concurrencia |
| Clientes: lista / crear / editar | Customer `/customers` (8102) | PUT con cabecera `If-Match` (_etag); 412 → recargar |
| ERP mock / fallos | ErpMock `GET/PUT /erp/_faults`, `GET /erp/orders/{id}` (8105) | sin auth; solo entorno dev; failureRate, latencyMs, failureStatus |
| Sesión / permisos | `GET /whoami` | roles → ocultar acciones de escritura (Viewer); Auditor sin acceso |
| Enlaces operativos | Dashboard Aspire 18888, Cosmos Explorer 1234, Grafana | tarjeta de "Observabilidad" |

No cubierto (sin API HTTP pública): Callback Function, File Processing (spool CSV) e Integration Service (consumidor de cola). Su efecto se ve en el estado de las órdenes. Subir CSV queda fuera salvo que se añada un endpoint (futuro).

## Arquitectura
- Angular standalone, signals, SCSS, Vitest, rutas lazy. Angular Material + CDK.
- `@azure/msal-angular` + `msal-browser` (MsalGuard, MsalInterceptor, SessionStorage). Mismo `clientId`/`authority`/scopes que `hub-web`; `redirectUri` http://localhost:4200.
- `core/`: `config.ts` (URLs por servicio y ids de Entra), `auth.service.ts` (usuario y roles desde `/whoami`), `error.interceptor.ts` (409/412/403 → mensaje), `role.guard.ts`.
- `data/`: clientes tipados (`orders.api.ts`, `customers.api.ts`, `query.api.ts`, `erp.api.ts`) con modelos tomados de `Order.cs`, `Customer.cs` y `ReadModels.cs`.
- `features/`: dashboard, orders (list, detail, form), customers (list, form), erp-faults, ops-links. Shell con `mat-sidenav`, usuario/rol y logout.
- Permisos (mirror de `RolePolicy`): Administrator y Operator leen y escriben; Viewer solo lee; Auditor no accede a órdenes ni clientes.

## Dependencia en el repo del hub (PR aparte)
El navegador llama directo a las APIs, así que necesitan CORS para `http://localhost:4200`:
- `docker-compose.yml` ejecuta los servicios en `Production` y el CORS `dev-spa` solo se activa en `Development`.
- El ERP mock no tiene CORS.
- Propuesta: hacer el CORS configurable por entorno y añadirlo al ERP mock.

## Fases (una rama/PR por fase, desde `develop`)
0. **Hecha.** Repo, README, CI (GitHub Actions: prettier, build, test).
1. **Hecha.** Scaffold Angular + Material + MSAL, shell, rutas protegidas, `whoami` y control por rol.
2. **Hecha.** Clientes: lista, crear, editar con `If-Match` y manejo de 412.
3. **Hecha.** Órdenes: búsqueda vía Query, crear, detalle por id + customerId, editar status/amount, manejo de 409.
4. **Hecha.** Dashboard con summary (gráficos simples) y auto-refresh.
5. Panel de fallos del ERP + vista de la orden en el ERP (comparar estado hub vs ERP) y enlaces de observabilidad.
6. **Hecha.** Docker: `Dockerfile` (build + nginx) y `docker-compose.yml` con el servicio `web` como proyecto aparte (el navegador, no el contenedor, llama al hub; no se toca el repo del hub); documentado en el README.
7. Pulido: accesibilidad, i18n es/en opcional, README con arquitectura.

## Verificación
- `npm test` (Vitest): servicios con `HttpTestingController`, guards por rol, interceptor de errores.
- `ng build` sin warnings.
- E2E manual contra `docker compose up --build -d` del hub: login Entra → crear cliente → crear orden → verla en la búsqueda → cambiar estado → verla en el ERP mock; inyectar fallos con el panel; probar con rol Viewer (solo lectura) y Auditor.
- Reportar qué se verificó y qué no (el login real con Entra depende de la cuenta).

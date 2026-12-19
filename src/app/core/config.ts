import { LogLevel } from '@azure/msal-browser';

// Identifiers, not secrets (same Entra app registration as the hub's own hub-web scaffold).
// Service URLs are the host ports published by the hub's docker-compose.yml.
export const config = {
  auth: {
    clientId: '104cdfb3-4a0b-4346-9041-0df431ea4dd8',
    authority: 'https://login.microsoftonline.com/a8488db2-1a5b-405e-9119-e0316128b224',
    redirectUri: 'http://localhost:4200',
    scopes: ['orders.read', 'orders.write', 'customers.read', 'customers.write'].map(
      (s) => `api://enterprise-integration-hub/${s}`,
    ),
    logLevel: LogLevel.Warning,
  },
  api: {
    orders: 'http://localhost:8101',
    customers: 'http://localhost:8102',
    query: 'http://localhost:8103',
    erp: 'http://localhost:8105',
  },
  links: {
    traces: 'http://localhost:18888',
    cosmos: 'http://localhost:1234',
  },
};

/** Roles defined by the hub (Hub.Common.Security.AppRoles). */
export type Role = 'Administrator' | 'Operator' | 'Viewer' | 'Auditor';

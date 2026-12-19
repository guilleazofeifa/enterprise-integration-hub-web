import { Routes } from '@angular/router';
import { MsalGuard } from '@azure/msal-angular';
import { canReadGuard } from './core/role.guard';
import { Shell } from './features/shell';
import { Forbidden } from './features/forbidden';

export const routes: Routes = [
  {
    path: '',
    component: Shell,
    canActivate: [MsalGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        canActivate: [canReadGuard],
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'orders',
        canActivate: [canReadGuard],
        loadComponent: () => import('./features/orders/orders').then((m) => m.Orders),
      },
      {
        path: 'customers',
        canActivate: [canReadGuard],
        loadComponent: () => import('./features/customers/customers').then((m) => m.Customers),
      },
      {
        path: 'erp',
        loadComponent: () => import('./features/erp/erp').then((m) => m.Erp),
      },
      { path: 'forbidden', component: Forbidden },
    ],
  },
];

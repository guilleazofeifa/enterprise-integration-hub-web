import { Routes } from '@angular/router';
import { MsalGuard } from '@azure/msal-angular';
import { canReadGuard } from './core/role.guard';
import { Shell } from './features/shell';
import { Forbidden, Placeholder } from './features/placeholder';

const page = (title: string) => ({ component: Placeholder, data: { title } });

export const routes: Routes = [
  {
    path: '',
    component: Shell,
    canActivate: [MsalGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      // Later phases replace each placeholder with its real, lazy-loaded feature.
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
      { path: 'erp', ...page('ERP mock') },
      { path: 'forbidden', component: Forbidden },
    ],
  },
];

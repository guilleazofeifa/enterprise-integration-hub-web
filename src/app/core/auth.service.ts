import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { MsalService } from '@azure/msal-angular';
import { Role, config } from './config';

export interface WhoAmI {
  subject: string | null;
  scopes: string[];
  roles: Role[];
}

/** Current user and what their role allows (mirrors Hub.Common.Security.RolePolicy). */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly msal = inject(MsalService);

  readonly me = signal<WhoAmI | null>(null);
  readonly username = computed(() => this.msal.instance.getAllAccounts()[0]?.username ?? '');
  readonly roles = computed(() => this.me()?.roles ?? []);
  /** Administrator, Operator and Viewer read orders and customers; Auditor does not. */
  readonly canRead = computed(() => this.hasAny('Administrator', 'Operator', 'Viewer'));
  readonly canWrite = computed(() => this.hasAny('Administrator', 'Operator'));

  private requested = false;

  /** Reads /whoami once; the route guards and the shell may both ask, and only the first call goes out. */
  load() {
    if (this.requested) return;
    this.requested = true;
    this.http.get<WhoAmI>(`${config.api.orders}/whoami`).subscribe({
      next: (me) => this.me.set(me),
      error: () => this.me.set({ subject: null, scopes: [], roles: [] }),
    });
  }

  logout() {
    this.msal.logoutRedirect();
  }

  private hasAny(...allowed: Role[]) {
    return this.roles().some((r) => allowed.includes(r));
  }
}

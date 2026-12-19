import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { MsalService } from '@azure/msal-angular';
import { firstValueFrom, isObservable } from 'rxjs';
import { AuthService } from './auth.service';
import { Role } from './config';
import { describeError } from './error.interceptor';
import { canReadGuard } from './role.guard';

function setup(roles: Role[] | null) {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: MsalService,
        useValue: { instance: { getAllAccounts: () => [{ username: 'a@b.c' }] } },
      },
      {
        provide: Router,
        useValue: { createUrlTree: (c: string[]) => ({ url: c.join('/') }) as unknown as UrlTree },
      },
    ],
  });
  const auth = TestBed.inject(AuthService);
  if (roles) auth.me.set({ subject: 's', scopes: [], roles });
  return auth;
}

describe('role permissions (mirror of RolePolicy)', () => {
  it.each([
    [['Administrator'], true, true],
    [['Operator'], true, true],
    [['Viewer'], true, false],
    [['Auditor'], false, false],
    [[], false, false],
  ] as [Role[], boolean, boolean][])('%j -> read %s, write %s', (roles, read, write) => {
    const auth = setup(roles);
    expect(auth.canRead()).toBe(read);
    expect(auth.canWrite()).toBe(write);
  });
});

describe('canReadGuard', () => {
  const run = async () => {
    const result = TestBed.runInInjectionContext(() => canReadGuard({} as never, {} as never));
    return isObservable(result) ? firstValueFrom(result) : result;
  };

  it('lets a Viewer in', async () => {
    setup(['Viewer']);
    expect(await run()).toBe(true);
  });

  it('sends an Auditor to /forbidden', async () => {
    setup(['Auditor']);
    expect(await run()).toEqual({ url: '/forbidden' });
  });
});

describe('describeError', () => {
  const err = (status: number, error?: unknown) => new HttpErrorResponse({ status, error });

  it('explains the statuses the hub uses', () => {
    expect(describeError(err(403))).toContain('role');
    expect(describeError(err(412))).toContain('Reload');
    expect(
      describeError(err(409, { error: 'Order is Completed and can no longer change.' })),
    ).toContain('Completed');
    expect(describeError(err(0))).toContain('not reachable');
  });
});

import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { toObservable } from '@angular/core/rxjs-interop';
import { filter, map, take } from 'rxjs';
import { AuthService } from './auth.service';

/** Lets the route open only when the user's role can read (waits for /whoami to answer first). */
export const canReadGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  // Guards run before the shell exists, so nothing else has asked for /whoami yet: ask here or this waits forever.
  auth.load();
  return toObservable(auth.me).pipe(
    filter((me) => me !== null),
    take(1),
    map(() => (auth.canRead() ? true : router.createUrlTree(['/forbidden']))),
  );
};

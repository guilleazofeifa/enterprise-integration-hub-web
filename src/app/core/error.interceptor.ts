import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';

/** Turns the hub's error answers into one readable message. Forms still receive the original error for field errors. */
export function describeError(e: HttpErrorResponse): string {
  switch (e.status) {
    case 0:
      return 'The service is not reachable (is the hub running, and is CORS enabled?).';
    case 401:
      return 'Your session expired or the token was rejected.';
    case 403:
      return 'Your role does not allow this action.';
    case 404:
      return 'Not found.';
    case 409:
      return e.error?.error ?? 'Conflict: the item changed or can no longer change.';
    case 412:
      return 'Someone else changed this item. Reload it and try again.';
    case 400:
      return 'Some fields are invalid.';
    default:
      return `Unexpected error (${e.status}).`;
  }
}

/** Set on a request whose 404 is an answer the page explains itself (no generic "Not found." toast). */
export const NOT_FOUND_IS_EXPECTED = new HttpContextToken<boolean>(() => false);

/** Validation errors (400 ValidationProblem) are shown next to the fields by the forms, so no snackbar for those. */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const snack = inject(MatSnackBar);
  return next(req).pipe(
    catchError((e: HttpErrorResponse) => {
      const expected = e.status === 404 && req.context.get(NOT_FOUND_IS_EXPECTED);
      if (e.status !== 400 && !expected) {
        snack.open(describeError(e), 'Close', { duration: 6000 });
      }
      return throwError(() => e);
    }),
  );
};

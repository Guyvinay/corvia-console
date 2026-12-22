import { HttpInterceptorFn, HttpRequest, HttpHandlerFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

let isRefreshing = false;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);
let last403NotificationTime = 0;

export const authInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
) => {
  const authService = inject(AuthService);
  const snackBar = inject(MatSnackBar);
  const token = authService.getToken();

  const isPublicEndpoint = req.url.includes('/api/v1/public/') || req.url.includes('/api/auth/login') || req.url.includes('/api/auth/refresh');

  const authReq = token && !isPublicEndpoint
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !isPublicEndpoint) {
        return handle401Error(req, next, authService);
      }
      if (err.status === 403) {
        handle403Error(err, snackBar);
      }
      return throwError(() => err);
    })
  );
};

function handle403Error(err: HttpErrorResponse, snackBar: MatSnackBar) {
  const now = Date.now();
  // Throttle 403 popup to avoid spamming multiple toasts for parallel 403 requests
  if (now - last403NotificationTime > 3000) {
    last403NotificationTime = now;
    let message = 'Access Denied: You do not have permission to view or execute this action.';

    if (typeof err.error === 'string' && err.error.trim().length > 0) {
      message = `Access Denied: ${err.error}`;
    } else if (err.error?.message) {
      message = `Access Denied: ${err.error.message}`;
    }

    snackBar.open(message, 'Dismiss', {
      duration: 5000,
      horizontalPosition: 'right',
      verticalPosition: 'bottom'
    });
  }
}

function handle401Error(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
  authService: AuthService
) {
  if (!isRefreshing) {
    isRefreshing = true;
    refreshTokenSubject.next(null);

    return authService.refreshToken().pipe(
      switchMap((res) => {
        isRefreshing = false;
        refreshTokenSubject.next(res.accessToken);

        const newReq = req.clone({
          setHeaders: { Authorization: `Bearer ${res.accessToken}` }
        });
        return next(newReq);
      }),
      catchError((err) => {
        isRefreshing = false;
        refreshTokenSubject.next(null);
        authService.logout();
        return throwError(() => err);
      })
    );
  } else {
    return refreshTokenSubject.pipe(
      filter((token) => token !== null),
      take(1),
      switchMap((token) => {
        const newReq = req.clone({
          setHeaders: { Authorization: `Bearer ${token}` }
        });
        return next(newReq);
      })
    );
  }
}

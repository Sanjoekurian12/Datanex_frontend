import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ProjectAccessService } from '../services/project-access.service';
import { ToastService } from '../services/toast.service';

export const apiRequestInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const projectAccess = inject(ProjectAccessService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const token = auth.token();
  const unlockTokens = projectAccess.headerValue();

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (!(req.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (unlockTokens) {
    headers['X-Project-Access-Tokens'] = unlockTokens;
  }

  return next(req.clone({ setHeaders: headers })).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !req.url.includes('/auth/login') && !req.url.includes('/auth/register')) {
        auth.signOut();
        toast.error('Session expired. Please sign in again.');
        void router.navigate(['/']);
      }
      return throwError(() => err);
    }),
  );
};

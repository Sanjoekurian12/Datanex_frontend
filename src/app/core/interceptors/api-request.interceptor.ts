import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ProjectAccessService } from '../services/project-access.service';
import { ToastService } from '../services/toast.service';

const INTERNAL_TECH_PATTERN =
  /\b(postgres|postgresql|gorm|sqlstate|sql|s3|aws|bucket|fiber|golang|panic|stacktrace|stack trace|dial tcp|econnrefused|localhost:\d+|127\.0\.0\.1|jwt|tokenKey|storage_dir|object_key)\b/i;

function sanitizeErrorResponse(err: HttpErrorResponse): HttpErrorResponse {
  const safeDefault =
    err.status === 0
      ? 'Service is temporarily unreachable. Please check your connection and try again.'
      : 'Something went wrong while processing your request. Please try again.';

  const rawBody = err.error && typeof err.error === 'object' ? (err.error as Record<string, unknown>) : null;
  const rawMessage = typeof rawBody?.['message'] === 'string' ? rawBody['message'].trim() : '';

  const shouldHideDetails =
    err.status === 0 ||
    err.status >= 500 ||
    !rawMessage ||
    INTERNAL_TECH_PATTERN.test(rawMessage);

  const sanitizedBody: Record<string, unknown> = rawBody ? { ...rawBody } : {};
  sanitizedBody['message'] = shouldHideDetails ? safeDefault : rawMessage;
  if (err.status >= 500 || err.status === 0) {
    delete sanitizedBody['data'];
    delete sanitizedBody['error'];
  }

  return new HttpErrorResponse({
    error: sanitizedBody,
    headers: err.headers,
    status: err.status,
    statusText: err.status >= 500 ? 'Service Error' : err.statusText,
    url: err.url ?? undefined,
  });
}

export const apiRequestInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const projectAccess = inject(ProjectAccessService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const unlockTokens = projectAccess.headerValue();

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (!(req.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (unlockTokens) {
    headers['X-Project-Access-Tokens'] = unlockTokens;
  }

  return next(req.clone({ setHeaders: headers, withCredentials: true })).pipe(
    catchError((err: HttpErrorResponse) => {
      const isPublicAuthCall =
        req.url.includes('/auth/login') ||
        req.url.includes('/auth/register') ||
        req.url.includes('/auth/verify-otp') ||
        req.url.includes('/auth/resend-otp') ||
        req.url.includes('/auth/logout');
      if (err.status === 401 && !isPublicAuthCall) {
        const hadSession = auth.isAuthenticated();
        auth.signOut(false);
        if (hadSession && !req.url.includes('/auth/me')) {
          toast.error('Session expired. Please sign in again.');
        }
        void router.navigate(['/']);
      }
      return throwError(() => sanitizeErrorResponse(err));
    }),
  );
};

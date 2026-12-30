import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, firstValueFrom, of, tap } from 'rxjs';
import { ApiClientService } from '../services/api-client.service';
import { ApiResponse } from '../../shared/models/api-response.model';
import { AvailableProject, GlobalRole, UserSummary } from '../../shared/models/platform.model';

export interface AuthResponsePayload {
  expires_at: string;
  user: UserSummary;
  project_id?: string;
  project_access_status?: string;
}

export interface OtpChallengePayload {
  requires_otp: boolean;
  challenge_token: string;
  email: string;
  expires_in_seconds: number;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiClientService);
  private readonly legacyTokenKey = 'datanex_jwt';
  private readonly userKey = 'datanex_user';

  readonly currentUser = signal<UserSummary | null>(this.readStoredUser());

  readonly isAuthenticated = computed(() => Boolean(this.currentUser()));
  readonly isAdmin = computed(() => this.currentUser()?.role === 'admin');

  constructor() {
    // Purge any legacy client-side JWT stored prior to HttpOnly cookie migration.
    this.removeStorage(this.legacyTokenKey);
  }

  async bootstrapSession(): Promise<void> {
    if (!this.currentUser()) {
      return;
    }
    try {
      await firstValueFrom(
        this.refreshMe().pipe(
          catchError(() => {
            this.clearLocalSession();
            return of(null);
          }),
        ),
      );
    } catch {
      this.clearLocalSession();
    }
  }

  listAvailableProjects(): Observable<ApiResponse<AvailableProject[]>> {
    return this.api.get<AvailableProject[]>('/auth/projects');
  }

  login(email: string, password: string): Observable<ApiResponse<OtpChallengePayload>> {
    return this.api.post<OtpChallengePayload>('/auth/login', { email, password });
  }

  verifyOtp(challengeToken: string, otpCode: string): Observable<ApiResponse<AuthResponsePayload>> {
    return this.api
      .post<AuthResponsePayload>('/auth/verify-otp', {
        challenge_token: challengeToken,
        otp_code: otpCode,
      })
      .pipe(
        tap((res) => {
          if (res.success && res.data) {
            this.persistSession(res.data);
          }
        }),
      );
  }

  resendOtp(challengeToken: string): Observable<ApiResponse<OtpChallengePayload>> {
    return this.api.post<OtpChallengePayload>('/auth/resend-otp', {
      challenge_token: challengeToken,
    });
  }

  register(payload: {
    full_name: string;
    username: string;
    email: string;
    password: string;
    role?: GlobalRole;
    project_id?: string;
  }): Observable<ApiResponse<AuthResponsePayload>> {
    return this.api.post<AuthResponsePayload>('/auth/register', payload).pipe(
      tap((res) => {
        if (res.success && res.data) {
          this.persistSession(res.data);
        }
      }),
    );
  }

  refreshMe(): Observable<ApiResponse<UserSummary>> {
    return this.api.get<UserSummary>('/auth/me').pipe(
      tap((res) => {
        if (res.success && res.data) {
          this.currentUser.set(res.data);
          this.writeStorage(this.userKey, JSON.stringify(res.data));
        }
      }),
    );
  }

  signOut(notifyServer = true): void {
    this.clearLocalSession();
    if (notifyServer) {
      this.api.post<void>('/auth/logout', {}).subscribe({ error: () => undefined });
    }
  }

  clearLocalSession(): void {
    const prevUserId = this.currentUser()?.id;
    this.currentUser.set(null);
    this.removeStorage(this.legacyTokenKey);
    this.removeStorage(this.userKey);
    if (prevUserId) {
      try {
        sessionStorage.removeItem(`datanex_project_unlocks:${prevUserId}`);
      } catch {
        // ignore storage failures
      }
    }
  }

  private persistSession(payload: AuthResponsePayload): void {
    this.removeStorage(this.legacyTokenKey);
    this.currentUser.set(payload.user);
    this.writeStorage(this.userKey, JSON.stringify(payload.user));
  }

  private readStoredUser(): UserSummary | null {
    const raw = this.readStorage(this.userKey);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as UserSummary;
    } catch {
      return null;
    }
  }

  private readStorage(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private writeStorage(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore restricted storage contexts.
    }
  }

  private removeStorage(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore restricted storage contexts.
    }
  }
}

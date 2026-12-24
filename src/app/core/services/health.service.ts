import { Injectable, inject, signal } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { ApiClientService } from './api-client.service';

export interface AppHealthPayload {
  service: string;
  status: string;
  environment: string;
  uptime: string;
  version: string;
}

export interface SystemHealthState {
  checkedAt: string | null;
  checking: boolean;
  apiOnline: boolean;
  dbOnline: boolean;
  app?: AppHealthPayload;
  errorMessage?: string;
}

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly api = inject(ApiClientService);

  readonly state = signal<SystemHealthState>({
    checkedAt: null,
    checking: false,
    apiOnline: false,
    dbOnline: false,
  });

  refresh(): void {
    this.state.update((prev) => ({ ...prev, checking: true, errorMessage: undefined }));

    this.api
      .get<AppHealthPayload>('/health')
      .pipe(
        map((res) => ({ ok: res.success, data: res.data })),
        catchError(() => of({ ok: false, data: undefined })),
      )
      .subscribe((app) => {
        this.state.set({
          checkedAt: new Date().toISOString(),
          checking: false,
          apiOnline: app.ok,
          dbOnline: app.ok,
          app: app.data,
          errorMessage: app.ok
            ? undefined
            : 'Service is currently unavailable. Please try again in a moment.',
        });
      });
  }
}

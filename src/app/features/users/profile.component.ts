import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'dn-profile',
  standalone: true,
  imports: [MatIconModule, PageHeaderComponent, StatusBadgeComponent, DatePipe],
  template: `
    <div class="dn-page">
      <dn-page-header
        eyebrow="Account"
        title="Profile & Preferences"
        subtitle="Review your account details and manage workspace appearance settings."
      />

      @if (auth.currentUser(); as user) {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section class="dn-card dn-card-elevated p-6 lg:col-span-5">
            <div class="flex items-start gap-4">
              <div class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-lg font-bold tracking-tight text-white shadow-sm">
                {{ initials(user.full_name) }}
              </div>
              <div class="min-w-0 flex-1">
                <p class="dn-eyebrow">Signed in</p>
                <h2 class="mt-1.5 text-xl font-semibold tracking-tight truncate">{{ user.full_name }}</h2>
                <p class="dn-caption mt-1 truncate">{{ user.email }}</p>
                <div class="mt-3 flex flex-wrap items-center gap-2">
                  <dn-status-badge [label]="user.role" tone="info" />
                  <dn-status-badge [label]="user.is_active ? 'Active' : 'Inactive'" [tone]="user.is_active ? 'success' : 'danger'" />
                </div>
              </div>
            </div>

            <div class="mt-6 border-t border-[var(--dn-border)] pt-5">
              <p class="dn-section-heading mb-4">Account details</p>
              <dl class="space-y-4 text-sm">
                <div class="flex items-start justify-between gap-4">
                  <dt class="dn-muted">Username</dt>
                  <dd class="font-mono text-xs text-[var(--dn-text)]">{{ user.username }}</dd>
                </div>
                <div class="flex items-start justify-between gap-4">
                  <dt class="dn-muted">Role</dt>
                  <dd class="font-medium text-[var(--dn-text)]">{{ formatRole(user.role) }}</dd>
                </div>
                <div class="flex items-start justify-between gap-4">
                  <dt class="dn-muted">Member since</dt>
                  <dd class="text-right text-[var(--dn-text)]">
                    <span class="block font-medium">{{ user.created_at | date: 'MMM d, y' }}</span>
                    <span class="dn-caption">{{ user.created_at | date: 'h:mm a' }}</span>
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <section class="dn-card p-6 lg:col-span-7">
            <div class="flex items-start justify-between gap-4">
              <div>
                <p class="dn-eyebrow">Workspace</p>
                <h3 class="mt-1.5 text-lg font-semibold tracking-tight">Appearance</h3>
                <p class="dn-caption mt-2 max-w-xl">Choose the interface theme used across the workspace, review queues, and annotation tools.</p>
              </div>
              <div class="hidden sm:flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] text-[var(--dn-text-muted)]">
                <mat-icon class="!text-[20px] !h-5 !w-5">{{ theme.mode() === 'dark' ? 'dark_mode' : 'light_mode' }}</mat-icon>
              </div>
            </div>

            <div class="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                (click)="theme.setMode('light')"
                [attr.aria-pressed]="theme.mode() === 'light'"
                class="group rounded-xl border p-4 text-left transition-all"
                [class.border-indigo-500]="theme.mode() === 'light'"
                [class.bg-indigo-50]="theme.mode() === 'light'"
                [class.ring-1]="theme.mode() === 'light'"
                [class.ring-indigo-500/30]="theme.mode() === 'light'"
                [class.border-[var(--dn-border)]]="theme.mode() !== 'light'"
                [class.bg-[var(--dn-surface-subtle)]]="theme.mode() !== 'light'"
                [class.hover:border-[var(--dn-border-strong)]]="theme.mode() !== 'light'"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--dn-border)] bg-white text-amber-500 shadow-xs">
                    <mat-icon class="!text-[20px] !h-5 !w-5">light_mode</mat-icon>
                  </div>
                  @if (theme.mode() === 'light') {
                    <span class="dn-chip !bg-indigo-500/10 !text-indigo-700 !ring-indigo-500/25 dark:!text-indigo-300">Selected</span>
                  }
                </div>
                <p class="mt-4 text-sm font-semibold text-[var(--dn-text)]">Light</p>
                <p class="dn-caption mt-1">Bright surfaces for well-lit environments.</p>
              </button>

              <button
                type="button"
                (click)="theme.setMode('dark')"
                [attr.aria-pressed]="theme.mode() === 'dark'"
                class="group rounded-xl border p-4 text-left transition-all"
                [class.border-indigo-500]="theme.mode() === 'dark'"
                [class.bg-indigo-500/10]="theme.mode() === 'dark'"
                [class.ring-1]="theme.mode() === 'dark'"
                [class.ring-indigo-500/30]="theme.mode() === 'dark'"
                [class.border-[var(--dn-border)]]="theme.mode() !== 'dark'"
                [class.bg-[var(--dn-surface-subtle)]]="theme.mode() !== 'dark'"
                [class.hover:border-[var(--dn-border-strong)]]="theme.mode() !== 'dark'"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-indigo-300 shadow-xs">
                    <mat-icon class="!text-[20px] !h-5 !w-5">dark_mode</mat-icon>
                  </div>
                  @if (theme.mode() === 'dark') {
                    <span class="dn-chip !bg-indigo-500/10 !text-indigo-700 !ring-indigo-500/25 dark:!text-indigo-300">Selected</span>
                  }
                </div>
                <p class="mt-4 text-sm font-semibold text-[var(--dn-text)]">Dark</p>
                <p class="dn-caption mt-1">Low-glare contrast for focused review work.</p>
              </button>
            </div>

            <div class="mt-6 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-4 py-3">
              <p class="dn-caption">
                <span class="font-medium text-[var(--dn-text)]">Current theme:</span>
                {{ theme.mode() === 'dark' ? 'Dark mode' : 'Light mode' }}. Your preference is saved on this device.
              </p>
            </div>
          </section>
        </div>
      } @else {
        <div class="dn-card p-8">
          <p class="dn-caption">Loading account details...</p>
        </div>
      }
    </div>
  `,
})
export class ProfileComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);

  ngOnInit(): void {
    this.auth.refreshMe().subscribe({ error: () => undefined });
  }

  protected initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return 'DX';
    }
    return parts.length === 1
      ? parts[0].slice(0, 2).toUpperCase()
      : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  protected formatRole(role: string): string {
    return role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

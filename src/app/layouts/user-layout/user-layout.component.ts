import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { filter, map } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { HealthService } from '../../core/services/health.service';
import { ThemeService } from '../../core/services/theme.service';
import { ClickOutsideDirective } from '../../shared/directives/click-outside.directive';
import { ConfirmModalComponent } from '../../shared/components/confirm-modal/confirm-modal.component';
import { ProjectUnlockModalComponent } from '../../shared/components/project-unlock-modal/project-unlock-modal.component';
import { ToastContainerComponent } from '../../shared/components/toast-container/toast-container.component';

@Component({
  selector: 'dn-user-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatIconModule,
    ClickOutsideDirective,
    ToastContainerComponent,
    ProjectUnlockModalComponent,
    ConfirmModalComponent,
  ],
  template: `
    <div class="flex min-h-dvh overflow-x-clip bg-[var(--dn-bg)] text-[var(--dn-text)]">
      <dn-toast-container />
      <dn-project-unlock-modal />
      <dn-confirm-modal />

      @if (mobileMenuOpen()) {
        <div
          class="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-sm lg:hidden"
          (click)="mobileMenuOpen.set(false)"
        ></div>
      }

      <aside
        class="dn-sidebar fixed inset-y-0 left-0 z-50 flex w-[min(82vw,17.5rem)] shrink-0 flex-col border-r border-[var(--dn-border)] transition-transform duration-200 lg:static lg:w-[17rem] lg:translate-x-0"
        [class.-translate-x-full]="!mobileMenuOpen()"
        [class.translate-x-0]="mobileMenuOpen()"
      >
        <div class="flex h-14 sm:h-16 items-center justify-between gap-2 border-b border-[var(--dn-border)] px-4 sm:px-5">
          <a routerLink="/dashboard" class="dn-brand" (click)="mobileMenuOpen.set(false)">
            <img src="assets/datanex-icon.png" alt="DATANEX" class="h-8 sm:h-9 w-auto object-contain shrink-0" />
            <span class="min-w-0">
              <span class="dn-brand-name text-sm">
                DATA<span class="bg-gradient-to-r from-[#06b6d4] via-[#2563eb] to-[#7c3aed] bg-clip-text text-transparent">NEX</span>
              </span>
              <span class="dn-brand-tagline truncate">Where Data Meets Intelligence.</span>
            </span>
          </a>
          <button
            type="button"
            (click)="mobileMenuOpen.set(false)"
            class="dn-icon-btn !h-8 !w-8 shrink-0 lg:hidden"
            aria-label="Close navigation"
          >
            <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">close</mat-icon>
          </button>
        </div>

        <nav class="dn-app-scroll flex-1 space-y-6 overflow-y-auto px-3 py-5">
          <div>
            <span class="dn-nav-section">Workspace</span>
            <div class="space-y-1">
              <a
                routerLink="/dashboard"
                routerLinkActive="dn-nav-link-active"
                class="dn-nav-link"
                (click)="mobileMenuOpen.set(false)"
              >
                <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">space_dashboard</mat-icon>
                Control Center
              </a>
              <a
                routerLink="/projects"
                routerLinkActive="dn-nav-link-active"
                class="dn-nav-link"
                (click)="mobileMenuOpen.set(false)"
              >
                <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">workspaces</mat-icon>
                Projects
              </a>
              <a
                routerLink="/annotations"
                routerLinkActive="dn-nav-link-active"
                class="dn-nav-link"
                (click)="mobileMenuOpen.set(false)"
              >
                <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">draw</mat-icon>
                Annotation Studio
              </a>
              <a
                routerLink="/my-activity"
                routerLinkActive="dn-nav-link-active"
                class="dn-nav-link"
                (click)="mobileMenuOpen.set(false)"
              >
                <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">timeline</mat-icon>
                My Activity
              </a>
              @if (auth.isAdmin()) {
                <a
                  routerLink="/datasets"
                  routerLinkActive="dn-nav-link-active"
                  class="dn-nav-link"
                  (click)="mobileMenuOpen.set(false)"
                >
                  <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">dataset</mat-icon>
                  Datasets
                </a>
              }
            </div>
          </div>

          @if (auth.isAdmin()) {
            <div>
              <span class="dn-nav-section">Quality Control</span>
              <div class="space-y-1">
                <a
                  routerLink="/data-review"
                  routerLinkActive="dn-nav-link-active"
                  class="dn-nav-link"
                  (click)="mobileMenuOpen.set(false)"
                >
                  <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">rule_folder</mat-icon>
                  Data Review
                </a>
                <a
                  routerLink="/reviews"
                  routerLinkActive="dn-nav-link-active"
                  class="dn-nav-link"
                  (click)="mobileMenuOpen.set(false)"
                >
                  <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">fact_check</mat-icon>
                  Annotation Review
                </a>
                <a
                  routerLink="/data-control"
                  routerLinkActive="dn-nav-link-active"
                  class="dn-nav-link"
                  (click)="mobileMenuOpen.set(false)"
                >
                  <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">manage_search</mat-icon>
                  Data Control
                </a>
                <a
                  routerLink="/users"
                  routerLinkActive="dn-nav-link-active"
                  class="dn-nav-link"
                  (click)="mobileMenuOpen.set(false)"
                >
                  <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">admin_panel_settings</mat-icon>
                  Team &amp; Roles
                </a>
              </div>
            </div>
          }
        </nav>
      </aside>

      <div class="flex min-w-0 flex-1 flex-col">
        <header class="sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-4 border-b border-[var(--dn-border)] bg-[var(--dn-surface)]/90 px-3 backdrop-blur-xl sm:px-6">
          <div class="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              (click)="mobileMenuOpen.set(true)"
              class="dn-icon-btn shrink-0 lg:hidden"
              aria-label="Open navigation"
            >
              <mat-icon>menu</mat-icon>
            </button>

            <a routerLink="/dashboard" class="dn-brand lg:hidden" aria-label="DATANEX home">
              <img src="assets/datanex-icon.png" alt="DATANEX" class="h-7 sm:h-8 w-auto object-contain shrink-0" />
              <span class="dn-brand-name text-xs">
                DATA<span class="bg-gradient-to-r from-[#06b6d4] via-[#2563eb] to-[#7c3aed] bg-clip-text text-transparent">NEX</span>
              </span>
            </a>

            <div class="hidden min-w-0 items-center gap-3 lg:flex">
              <div>
                <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--dn-text-subtle)]">
                  DATANEX Platform
                </p>
                <p class="truncate text-sm font-semibold leading-tight">{{ sectionTitle() }}</p>
              </div>
              <span class="h-6 w-px bg-[var(--dn-border)]"></span>
              <span class="dn-chip capitalize">{{ auth.currentUser()?.role }} workspace</span>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              (click)="health.refresh()"
              class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--dn-border)] px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold text-[var(--dn-text-muted)] transition-colors hover:bg-[var(--dn-surface-subtle)]"
              [attr.aria-label]="'System status: ' + healthLabel()"
              [title]="healthLabel()"
            >
              <span
                class="h-2 w-2 sm:h-1.5 sm:w-1.5 rounded-full"
                [class.animate-pulse]="health.state().checking"
                [class.bg-amber-500]="health.state().checking"
                [class.bg-emerald-500]="!health.state().checking && health.state().apiOnline && health.state().dbOnline"
                [class.bg-rose-500]="!health.state().checking && !(health.state().apiOnline && health.state().dbOnline)"
              ></span>
              <span class="hidden sm:inline">{{ healthLabel() }}</span>
            </button>

            <button type="button" (click)="theme.toggle()" class="dn-icon-btn !h-9 !w-9" [attr.aria-label]="theme.mode() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'">
              <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">
                {{ theme.mode() === 'dark' ? 'light_mode' : 'dark_mode' }}
              </mat-icon>
            </button>

            <div class="relative" (dnClickOutside)="profileMenuOpen.set(false)">
              <button
                type="button"
                (click)="profileMenuOpen.update((v) => !v)"
                class="flex items-center gap-2 rounded-lg border border-[var(--dn-border)] py-1 pl-1 pr-1.5 sm:py-1.5 sm:pl-1.5 sm:pr-2.5 transition-colors hover:bg-[var(--dn-surface-subtle)]"
              >
                <span class="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-cyan-500 text-[11px] font-bold text-white">
                  {{ initials() }}
                </span>
                <span class="hidden text-left md:block">
                  <span class="block text-xs font-semibold leading-none">{{ auth.currentUser()?.full_name }}</span>
                  <span class="mt-1 block text-[10px] capitalize text-[var(--dn-text-muted)]">{{ auth.currentUser()?.role }}</span>
                </span>
                <mat-icon class="!text-[16px] !h-4 !w-4 text-[var(--dn-text-subtle)]">expand_more</mat-icon>
              </button>

              @if (profileMenuOpen()) {
                <div class="dn-card dn-card-elevated dn-slide-up absolute right-0 z-50 mt-2 w-56 p-1.5 text-sm shadow-[var(--dn-shadow-lg)]">
                  <div class="border-b border-[var(--dn-border)] px-3 py-2">
                    <p class="truncate text-xs font-semibold">{{ auth.currentUser()?.full_name }}</p>
                    <p class="truncate text-[11px] text-[var(--dn-text-muted)]">{{ auth.currentUser()?.email }}</p>
                  </div>
                  <a
                    routerLink="/profile"
                    (click)="profileMenuOpen.set(false)"
                    class="dn-nav-link mt-1"
                  >
                    <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">person</mat-icon>
                    Profile settings
                  </a>
                  <button
                    type="button"
                    (click)="signOut()"
                    class="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">logout</mat-icon>
                    Sign Out
                  </button>
                </div>
              }
            </div>
          </div>
        </header>

        <main class="dn-page dn-fade-in w-full flex-1 px-3 py-3.5 sm:px-6 sm:py-5">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
})
export class UserLayoutComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  protected readonly health = inject(HealthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly mobileMenuOpen = signal(false);
  protected readonly profileMenuOpen = signal(false);
  protected readonly sectionTitle = signal('Control Center');

  private readonly routeTitles: Record<string, string> = {
    '/dashboard': 'Control Center',
    '/projects': 'Projects',
    '/data-review': 'Data Review',
    '/data-control': 'Data Control Ledger',
    '/annotations': 'Annotation Studio',
    '/my-activity': 'My Activity & Timeline',
    '/reviews': 'Annotation Review',
    '/datasets': 'Datasets',
    '/users': 'Team & Roles',
    '/profile': 'Profile',
  };

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        map((event) => this.resolveSectionTitle(event.urlAfterRedirects)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((title) => this.sectionTitle.set(title));
  }

  ngOnInit(): void {
    this.health.refresh();
    this.sectionTitle.set(this.resolveSectionTitle(this.router.url));
  }

  protected healthLabel(): string {
    if (this.health.state().checking) {
      return 'Checking';
    }
    return this.health.state().apiOnline && this.health.state().dbOnline ? 'Systems online' : 'Systems offline';
  }

  protected initials(): string {
    const name = this.auth.currentUser()?.full_name || 'Datanex';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return 'DX';
    }
    return parts.length === 1 ? parts[0].slice(0, 2).toUpperCase() : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  protected signOut(): void {
    this.profileMenuOpen.set(false);
    this.auth.signOut();
    void this.router.navigate(['/']);
  }

  private resolveSectionTitle(url: string): string {
    const path = url.split('?')[0];
    if (path.startsWith('/projects/')) {
      return 'Project Workspace';
    }
    if (path.startsWith('/annotations/')) {
      return 'Annotation Workspace';
    }
    return this.routeTitles[path] || 'Control Center';
  }
}

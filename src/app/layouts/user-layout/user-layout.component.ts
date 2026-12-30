import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { filter, map } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { HealthService } from '../../core/services/health.service';
import { NotificationsService } from '../../core/services/notifications.service';
import { ThemeService } from '../../core/services/theme.service';
import { AppNotification } from '../../shared/models/platform.model';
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

      @if (notifications.activePopup(); as popup) {
        <div
          class="dn-notif-popup dn-slide-up fixed right-3 top-[4.5rem] z-[95] overflow-hidden p-3.5 sm:right-6"
          role="status"
          aria-live="polite"
        >
          <div class="flex items-start gap-3">
            <button
              type="button"
              (click)="openNotificationItem(popup)"
              class="flex min-w-0 flex-1 items-start gap-3 text-left"
            >
              <span
                class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                [class]="notificationToneClass(popup.type)"
              >
                <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">{{ notificationIcon(popup.type) }}</mat-icon>
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-xs font-semibold text-[var(--dn-text)]">{{ popup.title }}</span>
                <span class="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-[var(--dn-text-muted)]">
                  {{ popup.message }}
                </span>
                @if (popup.action_url) {
                  <span class="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-500">
                    Open details
                    <mat-icon class="!text-[13px] !h-[13px] !w-[13px]">arrow_forward</mat-icon>
                  </span>
                }
              </span>
            </button>
            <button
              type="button"
              (click)="notifications.dismissPopup()"
              class="dn-icon-btn !h-7 !w-7 shrink-0 text-[var(--dn-text-subtle)]"
              aria-label="Dismiss notification"
            >
              <mat-icon class="!text-[16px] !h-4 !w-4">close</mat-icon>
            </button>
          </div>
          <div class="mt-2.5 h-0.5 w-full overflow-hidden rounded-full bg-[var(--dn-border)]">
            <div class="h-full w-full origin-left bg-indigo-500 animate-[shrink_3s_linear_forwards]"></div>
          </div>
        </div>
      }

      @if (notificationsOpen()) {
        <div
          class="dn-notif-popover dn-slide-up fixed right-3 top-[4.25rem] z-[90] overflow-hidden sm:right-6"
          (dnClickOutside)="notificationsOpen.set(false)"
        >
          <div class="flex items-center justify-between gap-2 border-b border-[var(--dn-border)] px-3.5 py-2.5">
            <div class="flex items-center gap-2">
              <p class="text-xs font-semibold text-[var(--dn-text)]">Notifications</p>
              @if (notifications.unreadCount() > 0) {
                <span class="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-500">
                  {{ notifications.unreadCount() }} new
                </span>
              }
            </div>
            @if (notifications.hasUnread()) {
              <button
                type="button"
                (click)="notifications.markAllRead()"
                class="text-[11px] font-semibold text-indigo-500 transition-colors hover:text-indigo-400"
              >
                Mark all read
              </button>
            }
          </div>

          <div class="max-h-96 overflow-y-auto divide-y divide-[var(--dn-border)]">
            @if (notifications.notifications().length === 0) {
              <div class="px-4 py-8 text-center">
                <mat-icon class="!text-[28px] !h-7 !w-7 text-[var(--dn-text-subtle)]">notifications_none</mat-icon>
                <p class="mt-2 text-xs font-medium text-[var(--dn-text-muted)]">You are all caught up</p>
                <p class="mt-0.5 text-[11px] text-[var(--dn-text-subtle)]">
                </p>
              </div>
            } @else {
              @for (item of notifications.notifications(); track item.id) {
                <button
                  type="button"
                  (click)="openNotificationItem(item)"
                  class="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--dn-surface-subtle)]"
                  [class.bg-indigo-500/5]="!item.is_read"
                >
                  <span
                    class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    [class]="notificationToneClass(item.type)"
                  >
                    <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">{{ notificationIcon(item.type) }}</mat-icon>
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="flex items-center justify-between gap-2">
                      <span class="truncate text-xs font-semibold text-[var(--dn-text)]">{{ item.title }}</span>
                      <span class="shrink-0 text-[10px] text-[var(--dn-text-subtle)]">{{ formatRelativeTime(item.created_at) }}</span>
                    </span>
                    <span class="mt-0.5 line-clamp-2 block text-[11px] leading-relaxed text-[var(--dn-text-muted)]">
                      {{ item.message }}
                    </span>
                  </span>
                  @if (!item.is_read) {
                    <span class="mt-2 h-2 w-2 shrink-0 rounded-full bg-indigo-500"></span>
                  }
                </button>
              }
            }
          </div>
        </div>
      }

      @if (mobileMenuOpen()) {
        <div
          class="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-sm lg:hidden"
          (click)="mobileMenuOpen.set(false)"
        ></div>
      }

      <aside
        class="dn-sidebar fixed inset-y-0 left-0 z-[70] flex w-[min(82vw,17.5rem)] shrink-0 flex-col border-r border-[var(--dn-border)] transition-transform duration-200 lg:static lg:w-[17rem] lg:translate-x-0"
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
        <header class="sticky top-0 z-40 flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-4 border-b border-[var(--dn-border)] bg-[var(--dn-surface)]/90 px-3 backdrop-blur-xl sm:px-6">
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

            <button
              type="button"
              (click)="toggleNotifications($event)"
              class="dn-icon-btn relative !h-9 !w-9"
              [attr.aria-label]="'Notifications (' + notifications.unreadCount() + ' unread)'"
              title="Notifications"
            >
              <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">
                {{ notifications.hasUnread() ? 'notifications_active' : 'notifications' }}
              </mat-icon>
              @if (notifications.unreadCount() > 0) {
                <span
                  class="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white shadow-sm"
                >
                  {{ notifications.unreadCount() > 99 ? '99+' : notifications.unreadCount() }}
                </span>
              }
            </button>

            <div class="relative" (dnClickOutside)="profileMenuOpen.set(false)">
              <button
                type="button"
                (click)="toggleProfileMenu()"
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
                <div class="dn-card dn-card-elevated dn-slide-up absolute right-0 z-50 mt-2 w-56 !max-w-none p-1.5 text-sm shadow-[var(--dn-shadow-lg)]">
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
  protected readonly notifications = inject(NotificationsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly mobileMenuOpen = signal(false);
  protected readonly profileMenuOpen = signal(false);
  protected readonly notificationsOpen = signal(false);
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
    this.notificationsOpen.set(false);
    this.auth.signOut();
    void this.router.navigate(['/']);
  }

  protected toggleNotifications(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.notificationsOpen();
    this.notificationsOpen.set(next);
    if (next) {
      this.profileMenuOpen.set(false);
      void this.notifications.refresh();
    }
  }

  protected toggleProfileMenu(): void {
    const next = !this.profileMenuOpen();
    this.profileMenuOpen.set(next);
    if (next) {
      this.notificationsOpen.set(false);
    }
  }

  protected openNotificationItem(item: AppNotification): void {
    this.notificationsOpen.set(false);
    void this.notifications.openNotification(item);
  }

  protected notificationIcon(type: string): string {
    switch (type) {
      case 'batch_assigned':
        return 'assignment_returned';
      case 'batch_accepted':
        return 'task_alt';
      case 'batch_recalled':
        return 'assignment_return';
      case 'annotation_rework':
        return 'edit_note';
      case 'admin_annotation_edited':
        return 'auto_fix_high';
      case 'annotation_approved':
      case 'data_approved':
      case 'project_access_approved':
      case 'project_access_granted':
        return 'check_circle';
      case 'annotation_rejected':
      case 'data_rejected':
      case 'project_access_rejected':
        return 'cancel';
      case 'annotation_review_pending':
      case 'data_review_pending':
        return 'rate_review';
      case 'project_access_requested':
        return 'person_add';
      case 'upload_permission_changed':
        return 'cloud_off';
      case 'role_changed':
        return 'manage_accounts';
      default:
        return 'notifications';
    }
  }

  protected notificationToneClass(type: string): string {
    switch (type) {
      case 'batch_assigned':
      case 'annotation_review_pending':
      case 'data_review_pending':
      case 'project_access_requested':
        return 'bg-indigo-500/15 text-indigo-500';
      case 'annotation_rework':
      case 'admin_annotation_edited':
      case 'batch_recalled':
      case 'upload_permission_changed':
        return 'bg-amber-500/15 text-amber-500';
      case 'annotation_approved':
      case 'data_approved':
      case 'batch_accepted':
      case 'project_access_approved':
      case 'project_access_granted':
        return 'bg-emerald-500/15 text-emerald-500';
      case 'annotation_rejected':
      case 'data_rejected':
      case 'project_access_rejected':
        return 'bg-rose-500/15 text-rose-500';
      default:
        return 'bg-cyan-500/15 text-cyan-500';
    }
  }

  protected formatRelativeTime(iso: string): string {
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) {
      return '';
    }
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) {
      return 'just now';
    }
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) {
      return `${diffMin}m ago`;
    }
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) {
      return `${diffHr}h ago`;
    }
    return new Date(ms).toLocaleDateString();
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

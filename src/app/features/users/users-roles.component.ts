import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { GlobalRole, Project, ProjectMember, UserSummary } from '../../shared/models/platform.model';
import { ProjectsService } from '../projects/projects.service';

@Component({
  selector: 'dn-users-roles',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    MatIconModule,
    PageHeaderComponent,
    StatusBadgeComponent,
    LoadingSkeletonComponent,
    EmptyStateComponent,
    ModalComponent,
  ],
  template: `
    <div class="dn-page dn-fade-in">
      <dn-page-header
        eyebrow="Administration"
        title="Team &amp; Role Management"
        subtitle="All self-registered users start as Collaborators. Promote trusted collaborators to Admin or manage system roles here."
      >
        <button type="button" (click)="loadUsers()" [disabled]="loading()" class="dn-btn dn-btn-secondary">
          <mat-icon class="!text-[16px] !h-4 !w-4">refresh</mat-icon>
          Refresh
        </button>
      </dn-page-header>

      <section class="dn-card p-4 mb-5">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="w-full min-w-0 sm:min-w-[220px] sm:flex-1 max-w-md">
            <label class="dn-label">Search users</label>
            <input
              type="search"
              [ngModel]="searchTerm()"
              (ngModelChange)="searchTerm.set($event)"
              placeholder="Search by name, username, or email..."
              class="dn-input"
            />
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            @for (tab of roleTabs; track tab.key) {
              <button
                type="button"
                (click)="roleFilter.set(tab.key)"
                class="dn-btn !px-3 !py-1.5 !text-xs"
                [class.dn-btn-primary]="roleFilter() === tab.key"
                [class.dn-btn-secondary]="roleFilter() !== tab.key"
              >
                {{ tab.label }}
              </button>
            }
          </div>

          <span class="dn-chip ml-auto">{{ filteredUsers().length }} user(s)</span>
        </div>
      </section>

      @if (loading()) {
        <dn-loading-skeleton [count]="4" gridClass="grid-cols-1" />
      } @else if (error()) {
        <dn-empty-state
          icon="error_outline"
          title="Could not load users"
          [description]="error()"
          actionLabel="Retry"
          (actionClick)="loadUsers()"
        />
      } @else if (filteredUsers().length === 0) {
        <dn-empty-state
          icon="group"
          title="No matching users"
          description="No users match your current search or role filter."
        />
      } @else {
        <!-- Mobile User Cards -->
        <div class="space-y-3 md:hidden">
          @for (u of filteredUsers(); track u.id) {
            <article class="dn-card p-3.5 space-y-3">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-xs font-bold text-indigo-600 dark:text-indigo-300">
                    {{ initials(u.full_name) }}
                  </span>
                  <div class="min-w-0">
                    <p class="font-semibold text-sm truncate">{{ u.full_name }}</p>
                    <p class="font-mono text-[11px] text-[var(--dn-text-muted)] truncate">&#64;{{ u.username }}</p>
                    <p class="text-xs text-[var(--dn-text-muted)] truncate">{{ u.email }}</p>
                  </div>
                </div>
                <div class="flex flex-col items-end gap-1 shrink-0">
                  <dn-status-badge
                    [label]="u.role === 'admin' ? 'Admin' : 'Collaborator'"
                    [tone]="u.role === 'admin' ? 'info' : 'neutral'"
                  />
                  <dn-status-badge
                    [label]="u.is_active ? 'Active' : 'Inactive'"
                    [tone]="u.is_active ? 'success' : 'danger'"
                  />
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dn-border)] pt-2.5">
                <div class="flex items-center gap-2 text-xs text-[var(--dn-text-muted)]">
                  @if (u.role === 'admin') {
                    <span class="dn-chip !text-[11px]">All projects</span>
                  } @else {
                    <button
                      type="button"
                      (click)="openAccessModal(u)"
                      class="dn-chip !text-[11px] hover:border-indigo-500/40"
                    >
                      <mat-icon class="!text-[13px] !h-3.5 !w-3.5">vpn_key</mat-icon>
                      {{ approvedProjectCount(u.id) }} {{ approvedProjectCount(u.id) === 1 ? 'project' : 'projects' }}
                    </button>
                  }
                  <span>{{ u.created_at | date: 'MMM d, y' }}</span>
                </div>

                @if (u.id === auth.currentUser()?.id) {
                  <span class="dn-chip">You (Current Admin)</span>
                } @else if (u.role === 'collaborator') {
                  <div class="flex w-full flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      (click)="openAccessModal(u)"
                      class="dn-btn dn-btn-secondary flex-1 !px-3 !py-1.5 !text-xs"
                    >
                      <mat-icon class="!text-[15px] !h-4 !w-4">group_add</mat-icon>
                      Project Access
                    </button>
                    <button
                      type="button"
                      (click)="changeRole(u, 'admin')"
                      [disabled]="updatingId() === u.id"
                      class="dn-btn dn-btn-primary flex-1 !px-3 !py-1.5 !text-xs"
                    >
                      <mat-icon class="!text-[15px] !h-4 !w-4">upgrade</mat-icon>
                      {{ updatingId() === u.id ? 'Promoting...' : 'Make Admin' }}
                    </button>
                  </div>
                } @else {
                  <button
                    type="button"
                    (click)="changeRole(u, 'collaborator')"
                    [disabled]="updatingId() === u.id"
                    class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                  >
                    {{ updatingId() === u.id ? 'Updating...' : 'Set as Collaborator' }}
                  </button>
                }
              </div>
            </article>
          }
        </div>

        <div class="hidden md:block dn-card overflow-hidden">
          <div class="dn-table-wrap !border-0 !rounded-none">
            <table class="dn-table">
              <thead>
                <tr>
                  <th class="dn-th">User</th>
                  <th class="dn-th">Email</th>
                  <th class="dn-th">Role</th>
                  <th class="dn-th">Status</th>
                  <th class="dn-th">Permitted Projects</th>
                  <th class="dn-th">Joined</th>
                  <th class="dn-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (u of filteredUsers(); track u.id) {
                  <tr class="dn-tr">
                    <td class="dn-td">
                      <div class="flex items-center gap-3">
                        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-xs font-bold text-indigo-600 dark:text-indigo-300">
                          {{ initials(u.full_name) }}
                        </span>
                        <div class="min-w-0">
                          <p class="font-semibold text-sm truncate">{{ u.full_name }}</p>
                          <p class="font-mono text-[11px] text-[var(--dn-text-muted)]">&#64;{{ u.username }}</p>
                        </div>
                      </div>
                    </td>
                    <td class="dn-td text-xs text-[var(--dn-text-muted)]">{{ u.email }}</td>
                    <td class="dn-td">
                      <dn-status-badge
                        [label]="u.role === 'admin' ? 'Admin' : 'Collaborator'"
                        [tone]="u.role === 'admin' ? 'info' : 'neutral'"
                      />
                    </td>
                    <td class="dn-td">
                      <dn-status-badge
                        [label]="u.is_active ? 'Active' : 'Inactive'"
                        [tone]="u.is_active ? 'success' : 'danger'"
                      />
                    </td>
                    <td class="dn-td">
                      @if (u.role === 'admin') {
                        <span class="dn-chip !text-[11px]">All projects (Admin)</span>
                      } @else {
                        <button
                          type="button"
                          (click)="openAccessModal(u)"
                          class="dn-chip !text-[11px] hover:border-indigo-500/40"
                          title="Manage project access for this collaborator"
                        >
                          <mat-icon class="!text-[13px] !h-3.5 !w-3.5">vpn_key</mat-icon>
                          {{ approvedProjectCount(u.id) }} {{ approvedProjectCount(u.id) === 1 ? 'project' : 'projects' }}
                        </button>
                      }
                    </td>
                    <td class="dn-td text-xs text-[var(--dn-text-muted)]">{{ u.created_at | date: 'MMM d, y' }}</td>
                    <td class="dn-td text-right">
                      @if (u.id === auth.currentUser()?.id) {
                        <span class="dn-chip">You (Current Admin)</span>
                      } @else if (u.role === 'collaborator') {
                        <div class="inline-flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            (click)="openAccessModal(u)"
                            class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                          >
                            <mat-icon class="!text-[15px] !h-4 !w-4">group_add</mat-icon>
                            Grant Project Access
                          </button>
                          <button
                            type="button"
                            (click)="changeRole(u, 'admin')"
                            [disabled]="updatingId() === u.id"
                            class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
                          >
                            <mat-icon class="!text-[15px] !h-4 !w-4">upgrade</mat-icon>
                            {{ updatingId() === u.id ? 'Promoting...' : 'Promote to Admin' }}
                          </button>
                        </div>
                      } @else {
                        <button
                          type="button"
                          (click)="changeRole(u, 'collaborator')"
                          [disabled]="updatingId() === u.id"
                          class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                        >
                          {{ updatingId() === u.id ? 'Updating...' : 'Set as Collaborator' }}
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <dn-modal
        [open]="accessTarget() !== null"
        size="lg"
        [title]="'Project Access · ' + (accessTarget()?.full_name || 'Collaborator')"
        subtitle="Directly grant or revoke project access without requiring a request from the collaborator. Each approved project generates a permanent 4-digit access code."
        (closed)="accessTarget.set(null)"
      >
        @if (accessTarget(); as target) {
          <div class="space-y-3">
            @if (projects().length === 0) {
              <dn-empty-state
                icon="workspaces"
                title="No projects created yet"
                description="Create a project first before assigning collaborator access."
              />
            } @else {
              <div class="dn-table-wrap">
                <table class="dn-table min-w-[540px]">
                  <thead>
                    <tr>
                      <th class="dn-th">Project</th>
                      <th class="dn-th">Mode &amp; Classes</th>
                      <th class="dn-th">Access Code &amp; Status</th>
                      <th class="dn-th text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (proj of projects(); track proj.id) {
                      @let membership = membershipFor(proj, target.id);
                      <tr class="dn-tr">
                        <td class="dn-td">
                          <span class="text-sm font-semibold">{{ proj.name }}</span>
                        </td>
                        <td class="dn-td text-xs text-[var(--dn-text-muted)]">
                          {{ formatMode(proj.annotation_type) }} · {{ proj.classes.length }} classes
                        </td>
                        <td class="dn-td">
                          <div class="flex flex-wrap items-center gap-2">
                            @if (membership?.status === 'approved') {
                              @if (membership?.access_code) {
                                <button
                                  type="button"
                                  (click)="copyCode(membership!.access_code!)"
                                  class="dn-code inline-flex items-center gap-1.5 hover:border-indigo-500/40"
                                  title="Copy permanent 4-digit access code"
                                >
                                  <span class="font-bold tracking-widest">{{ membership!.access_code }}</span>
                                  <mat-icon class="!text-[13px] !h-3.5 !w-3.5">content_copy</mat-icon>
                                </button>
                              }
                              <dn-status-badge label="Approved" tone="success" />
                            } @else if (membership?.status === 'pending') {
                              <dn-status-badge label="Pending" tone="warning" />
                            } @else {
                              <dn-status-badge label="Not granted" tone="neutral" />
                            }
                          </div>
                        </td>
                        <td class="dn-td text-right">
                          @if (membership?.status === 'approved') {
                            <button
                              type="button"
                              (click)="revokeFromProject(proj, membership!)"
                              [disabled]="grantingProjectId() === proj.id"
                              class="dn-btn dn-btn-danger !px-2.5 !py-1.5 !text-xs"
                            >
                              {{ grantingProjectId() === proj.id ? 'Updating...' : 'Remove' }}
                            </button>
                          } @else {
                            <button
                              type="button"
                              (click)="grantToProject(proj, target)"
                              [disabled]="grantingProjectId() === proj.id"
                              class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
                            >
                              <mat-icon class="!text-[15px] !h-4 !w-4">lock_open</mat-icon>
                              {{ grantingProjectId() === proj.id ? 'Granting...' : 'Grant Access' }}
                            </button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        }
      </dn-modal>
    </div>
  `,
})
export class UsersRolesComponent implements OnInit {
  private readonly projectsService = inject(ProjectsService);
  protected readonly auth = inject(AuthService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly users = signal<UserSummary[]>([]);
  protected readonly projects = signal<Project[]>([]);
  protected readonly searchTerm = signal('');
  protected readonly roleFilter = signal<'all' | GlobalRole>('all');
  protected readonly updatingId = signal<string | null>(null);
  protected readonly accessTarget = signal<UserSummary | null>(null);
  protected readonly grantingProjectId = signal<string | null>(null);

  protected readonly roleTabs = [
    { key: 'all' as const, label: 'All' },
    { key: 'collaborator' as const, label: 'Collaborators' },
    { key: 'admin' as const, label: 'Admins' },
  ];

  protected readonly filteredUsers = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const role = this.roleFilter();
    return this.users().filter((u) => {
      const matchesRole = role === 'all' || u.role === role;
      const matchesQuery =
        !q ||
        u.full_name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  });

  ngOnInit(): void {
    this.loadUsers();
  }

  protected loadUsers(): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      users: this.projectsService.listUsers(),
      projects: this.projectsService.listProjects(),
    }).subscribe({
      next: ({ users, projects }) => {
        this.users.set(users);
        this.projects.set(projects);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Unable to load users.');
        this.loading.set(false);
      },
    });
  }

  protected openAccessModal(user: UserSummary): void {
    this.accessTarget.set(user);
  }

  protected membershipFor(project: Project, userId: string): ProjectMember | undefined {
    return project.members?.find((m) => m.user_id === userId);
  }

  protected approvedProjectCount(userId: string): number {
    return this.projects().filter((p) => p.members?.some((m) => m.user_id === userId && m.status === 'approved')).length;
  }

  protected grantToProject(project: Project, user: UserSummary): void {
    if (this.grantingProjectId()) return;
    this.grantingProjectId.set(project.id);
    this.projectsService.grantAccess(project.id, { user_id: user.id, role: 'collaborator' }).subscribe({
      next: (member) => {
        this.grantingProjectId.set(null);
        this.projects.update((prev) =>
          prev.map((p) => {
            if (p.id !== project.id) return p;
            const others = (p.members ?? []).filter((m) => m.user_id !== user.id);
            return { ...p, members: [...others, member] };
          }),
        );
        this.toast.success(
          member.access_code
            ? `Granted ${user.full_name} access to ${project.name} (Code: ${member.access_code})`
            : `Granted ${user.full_name} access to ${project.name}.`,
        );
      },
      error: (err) => {
        this.grantingProjectId.set(null);
        this.toast.error(err?.error?.message || 'Could not grant project access.');
      },
    });
  }

  protected revokeFromProject(project: Project, membership: ProjectMember): void {
    if (this.grantingProjectId()) return;
    this.confirmDialog.confirm(
      {
        title: `Revoke access to "${project.name}"?`,
        message: `${membership.full_name || 'This collaborator'} will lose access to "${project.name}" and their 4-digit access code will be invalidated.`,
        confirmLabel: 'Revoke access',
      },
      () => {
        this.grantingProjectId.set(project.id);
        this.projectsService.removeMember(project.id, membership.id).subscribe({
          next: () => {
            this.grantingProjectId.set(null);
            this.projects.update((prev) =>
              prev.map((p) =>
                p.id === project.id ? { ...p, members: (p.members ?? []).filter((m) => m.id !== membership.id) } : p,
              ),
            );
            this.toast.success(`Removed access from ${project.name}.`);
          },
          error: (err) => {
            this.grantingProjectId.set(null);
            this.toast.error(err?.error?.message || 'Could not remove access.');
          },
        });
      },
    );
  }

  protected copyCode(code: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      this.toast.success(`Copied 4-digit code ${code}`);
    }
  }

  protected formatMode(mode: string): string {
    return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected changeRole(user: UserSummary, role: GlobalRole): void {
    if (this.updatingId()) return;
    this.updatingId.set(user.id);
    this.projectsService.updateUserRole(user.id, role).subscribe({
      next: (updated) => {
        this.updatingId.set(null);
        this.users.update((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        this.toast.success(
          role === 'admin'
            ? `${updated.full_name} promoted to Admin.`
            : `${updated.full_name} updated to Collaborator.`,
        );
      },
      error: (err) => {
        this.updatingId.set(null);
        this.toast.error(err?.error?.message || 'Could not update role.');
      },
    });
  }

  protected initials(name: string): string {
    const parts = (name || 'U').trim().split(/\s+/);
    return parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : parts[0].slice(0, 2).toUpperCase();
  }
}

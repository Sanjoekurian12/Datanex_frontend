import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { HealthService } from '../../core/services/health.service';
import { ProjectAccessService } from '../../core/services/project-access.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ItemTimelineModalComponent } from '../../shared/components/item-timeline-modal/item-timeline-modal.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { StatusTone, StatMetric } from '../../shared/models/dashboard.model';
import { DashboardSummary, MyActivity, Project } from '../../shared/models/platform.model';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { ContributionsService } from '../contributions/contributions.service';
import { DatasetsService } from '../datasets/datasets.service';
import { ProjectsService } from '../projects/projects.service';

@Component({
  selector: 'dn-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    MatIconModule,
    StatCardComponent,
    StatusBadgeComponent,
    LoadingSkeletonComponent,
    EmptyStateComponent,
    ItemTimelineModalComponent,
    RelativeTimePipe,
  ],
  template: `
    <section class="dn-slide-up relative mb-5 sm:mb-6 overflow-hidden rounded-2xl border border-[var(--dn-border)] bg-[var(--dn-surface)] p-4 shadow-[var(--dn-shadow-md)] sm:p-8">
      <div class="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl"></div>
      <div class="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl"></div>
      <div class="relative flex flex-col gap-5 sm:gap-7 lg:flex-row lg:items-end lg:justify-between">
        <div class="min-w-0">
          <div class="flex items-center gap-3">
            <img src="assets/datanex-icon.png" alt="DATANEX" class="h-9 sm:h-10 w-auto object-contain shrink-0" />
            <div>
              <p class="text-[10px] font-bold uppercase tracking-[0.24em] text-[var(--dn-accent)]">
                DATA<span class="bg-gradient-to-r from-[#06b6d4] via-[#2563eb] to-[#7c3aed] bg-clip-text text-transparent">NEX</span> Platform
              </p>
              <p class="text-xs font-semibold text-[var(--dn-text)]">Where Data Meets Intelligence.</p>
            </div>
          </div>

          <p class="dn-eyebrow mt-5 sm:mt-7">{{ auth.isAdmin() ? 'Live Workspace' : 'Collaborator Workspace' }}</p>
          <h1 class="mt-1.5 sm:mt-2 text-2xl font-bold leading-tight tracking-tight sm:text-3xl lg:text-4xl">
            {{ auth.isAdmin() ? 'Command Center' : 'My Contributor Hub' }}
          </h1>
          <p class="dn-caption mt-3 max-w-2xl text-sm sm:text-base">
            {{
              auth.isAdmin()
                ? 'Monitor the complete vision pipeline across projects, verification, annotation, review, and production-ready datasets.'
                : 'Request project access, upload images for admin QA, annotate approved items, and track your full activity timeline.'
            }}
          </p>
        </div>

        <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-4 py-3">
            <p class="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--dn-text-subtle)]">System State</p>
            <p class="mt-1.5 inline-flex items-center gap-2 text-xs font-semibold">
              <span
                class="h-1.5 w-1.5 rounded-full"
                [class.animate-pulse]="health.state().checking"
                [class.bg-amber-500]="health.state().checking"
                [class.bg-emerald-500]="!health.state().checking && health.state().apiOnline && health.state().dbOnline"
                [class.bg-rose-500]="!health.state().checking && !(health.state().apiOnline && health.state().dbOnline)"
              ></span>
              {{ health.state().checking ? 'Checking services' : health.state().apiOnline && health.state().dbOnline ? 'All systems operational' : 'Service unavailable' }}
            </p>
          </div>
          <a routerLink="/projects" class="dn-btn dn-btn-primary">
            <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">workspaces</mat-icon>
            {{ auth.isAdmin() ? 'Manage Projects' : 'Browse Projects' }}
          </a>
        </div>
      </div>
    </section>

    @if (loading()) {
      <dn-loading-skeleton [count]="6" gridClass="grid-cols-1 sm:grid-cols-2 xl:grid-cols-3" />
    } @else if (error()) {
      <dn-empty-state
        icon="cloud_off"
        title="Unable to load live metrics"
        [description]="error()"
        actionLabel="Retry"
        (actionClick)="load()"
      />
    } @else {
      <section class="dn-section grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        @for (metric of metrics(); track metric.id) {
          <dn-stat-card [metric]="metric" />
        }
      </section>

      <section class="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div class="dn-card lg:col-span-8">
          <div class="dn-card-header">
            <div>
              <h2 class="dn-card-title">Projects Overview</h2>
              <p class="dn-card-subtitle">Live workspace inventory and access state.</p>
            </div>
            <a routerLink="/projects" class="dn-btn dn-btn-ghost !text-xs">
              View all
              <mat-icon class="!text-[16px] !h-4 !w-4">arrow_forward</mat-icon>
            </a>
          </div>

          <div class="dn-card-body !p-0">
            @if (visibleProjects().length === 0) {
              <div class="p-4 sm:p-5">
                <dn-empty-state
                  icon="workspaces"
                  [title]="auth.isAdmin() ? 'No projects created yet' : 'No permitted projects yet'"
                  [description]="
                    auth.isAdmin()
                      ? 'Create your first annotation project and define its label classes to get started.'
                      : 'Your administrator has not granted project access yet. Check Projects to view available workspaces or wait for access.'
                  "
                />
              </div>
            } @else {
              <div class="dn-table-wrap !border-0 !rounded-none">
                <table class="dn-table min-w-[540px]">
                  <thead>
                    <tr>
                      <th class="dn-th">Project</th>
                      <th class="dn-th">Mode &amp; Classes</th>
                      <th class="dn-th">Access</th>
                      <th class="dn-th">Updated</th>
                      <th class="dn-th text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of visibleProjects(); track p.id) {
                      <tr class="dn-tr group">
                        <td class="dn-td">
                          <div class="flex items-center gap-2.5 min-w-0">
                            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                              <mat-icon class="!text-[16px] !h-4 !w-4">
                                {{ projectAccess.needsCodeUnlock(p) ? 'lock' : 'workspaces' }}
                              </mat-icon>
                            </span>
                            <button
                              type="button"
                              (click)="openProject(p)"
                              class="truncate text-left text-sm font-semibold text-[var(--dn-text)] hover:text-[var(--dn-accent)] transition-colors"
                            >
                              {{ p.name }}
                            </button>
                          </div>
                        </td>
                        <td class="dn-td text-xs text-[var(--dn-text-muted)]">
                          {{ formatMode(p.annotation_type) }} · {{ p.classes.length }} classes
                        </td>
                        <td class="dn-td">
                          <dn-status-badge
                            [label]="accessLabel(p.my_access_status)"
                            [tone]="accessTone(p.my_access_status)"
                          />
                        </td>
                        <td class="dn-td text-xs text-[var(--dn-text-muted)]">
                          {{ p.updated_at | relativeTime }}
                        </td>
                        <td class="dn-td text-right">
                          <button
                            type="button"
                            (click)="openProject(p)"
                            class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs"
                          >
                            Open
                            <mat-icon class="!text-[15px] !h-4 !w-4">chevron_right</mat-icon>
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        </div>

        <div class="dn-card lg:col-span-4">
          <div class="dn-card-header">
            <div>
              <h2 class="dn-card-title">Pipeline Shortcuts</h2>
              <p class="dn-card-subtitle">Jump into active review and annotation queues.</p>
            </div>
          </div>
          <div class="dn-card-body space-y-2.5">
            @if (auth.isAdmin()) {
              <a routerLink="/data-review" class="dn-list-row">
                <span class="flex items-center gap-2.5 text-sm font-medium">
                  <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-amber-500">rule_folder</mat-icon>
                  Data Review
                </span>
                <span class="dn-code">{{ summary()?.pending_data_reviews ?? 0 }}</span>
              </a>
            }

            <a routerLink="/annotations" class="dn-list-row">
              <span class="flex items-center gap-2.5 text-sm font-medium">
                <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-indigo-500">draw</mat-icon>
                Annotation Queue
              </span>
              <span class="dn-code">{{ auth.isAdmin() ? (summary()?.unannotated_items ?? 0) : (myActivity()?.stats?.ready_to_annotate ?? 0) }}</span>
            </a>

            <a routerLink="/my-activity" class="dn-list-row">
              <span class="flex items-center gap-2.5 text-sm font-medium">
                <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-violet-500">timeline</mat-icon>
                My Activity & Status
              </span>
              <span class="dn-code">{{ myActivity()?.events?.length ?? 0 }}</span>
            </a>

            @if (auth.isAdmin()) {
              <a routerLink="/reviews" class="dn-list-row">
                <span class="flex items-center gap-2.5 text-sm font-medium">
                  <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-cyan-500">fact_check</mat-icon>
                  Annotation Review
                </span>
                <span class="dn-code">{{ summary()?.pending_annotation_reviews ?? 0 }}</span>
              </a>

              <a routerLink="/datasets" class="dn-list-row">
                <span class="flex items-center gap-2.5 text-sm font-medium">
                  <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-emerald-500">dataset</mat-icon>
                  Approved Datasets
                </span>
                <span class="dn-code">{{ summary()?.approved_dataset_items ?? 0 }}</span>
              </a>
            }
          </div>
        </div>
      </section>

      @if (!auth.isAdmin() && (myActivity()?.events?.length ?? 0) > 0) {
        <section class="dn-card mt-6">
          <div class="dn-card-header">
            <div>
              <h2 class="dn-card-title">Recent Activity Timeline</h2>
              <p class="dn-card-subtitle">Latest uploads, annotations, and QA feedback on your work.</p>
            </div>
            <a routerLink="/my-activity" class="dn-btn dn-btn-ghost !text-xs">
              Full timeline
              <mat-icon class="!text-[16px] !h-4 !w-4">arrow_forward</mat-icon>
            </a>
          </div>
          <div class="dn-card-body space-y-2.5">
            @for (ev of (myActivity()?.events ?? []).slice(0, 6); track ev.id) {
              <div class="dn-list-row !flex-col !items-start sm:!flex-row sm:!items-center">
                <div class="min-w-0 w-full sm:flex-1">
                  <p class="text-sm font-medium truncate">{{ ev.summary }}</p>
                  <p class="dn-caption truncate">
                    {{ ev.item_file_name || 'Image' }} · {{ ev.project_name || 'Project' }} · {{ ev.created_at | relativeTime }}
                  </p>
                </div>
                <button
                  type="button"
                  (click)="timelineItemId.set(ev.data_item_id)"
                  class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs shrink-0"
                >
                  <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
                  Timeline
                </button>
              </div>
            }
          </div>
        </section>
      }
    }

    <dn-item-timeline-modal
      [itemId]="timelineItemId()"
      (closed)="timelineItemId.set(null)"
      (itemUpdated)="load()"
      (itemDeleted)="load()"
    />
  `,
})
export class DashboardComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly projectAccess = inject(ProjectAccessService);
  protected readonly health = inject(HealthService);
  private readonly router = inject(Router);
  private readonly contributionsService = inject(ContributionsService);
  private readonly datasetsService = inject(DatasetsService);
  private readonly projectsService = inject(ProjectsService);
  private readonly toast = inject(ToastService);

  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly summary = signal<DashboardSummary | null>(null);
  protected readonly myActivity = signal<MyActivity | null>(null);
  protected readonly projects = signal<Project[]>([]);
  protected readonly timelineItemId = signal<string | null>(null);

  protected readonly visibleProjects = computed(() => {
    const all = this.projects();
    if (this.auth.isAdmin()) {
      return all;
    }
    return all.filter((p) => p.my_access_status === 'approved' || p.my_access_status === 'pending');
  });

  protected readonly metrics = computed<StatMetric[]>(() => {
    if (!this.auth.isAdmin()) {
      const act = this.myActivity();
      const projs = this.projects();
      const approvedProjects = projs.filter((p) => p.my_access_status === 'approved').length;
      const pendingRequests = projs.filter((p) => p.my_access_status === 'pending').length;
      return [
        {
          id: 'collab-projects',
          label: 'Approved Projects',
          value: approvedProjects,
          delta: `${pendingRequests} pending request(s)`,
          trend: 'neutral',
          icon: 'workspaces',
          accent: 'indigo',
        },
        {
          id: 'collab-uploaded',
          label: 'My Uploads',
          value: act?.stats.total_uploaded ?? 0,
          delta: `${act?.stats.pending_data_review ?? 0} in Data QA`,
          trend: 'neutral',
          icon: 'cloud_upload',
          accent: 'cyan',
        },
        {
          id: 'collab-ready',
          label: 'Ready to Annotate',
          value: act?.stats.ready_to_annotate ?? 0,
          delta: 'Across approved projects',
          trend: 'neutral',
          icon: 'draw',
          accent: 'violet',
        },
        {
          id: 'collab-annotated',
          label: 'Annotated by Me',
          value: act?.stats.annotated_by_me ?? 0,
          delta: `${act?.stats.pending_label_qa ?? 0} awaiting QA`,
          trend: 'up',
          icon: 'label',
          accent: 'amber',
        },
        {
          id: 'collab-changes',
          label: 'Needs Attention',
          value: (act?.stats.changes_requested ?? 0) + (act?.stats.rejected_uploads ?? 0),
          delta: 'Changes requested / rejected',
          trend: ((act?.stats.changes_requested ?? 0) + (act?.stats.rejected_uploads ?? 0)) > 0 ? 'down' : 'neutral',
          icon: 'feedback',
          accent: 'amber',
        },
        {
          id: 'collab-approved',
          label: 'Approved to Dataset',
          value: act?.stats.approved_for_dataset ?? 0,
          delta: 'Accepted contributions',
          trend: 'up',
          icon: 'task_alt',
          accent: 'emerald',
        },
      ];
    }

    const s = this.summary();
    if (!s) {
      return [];
    }
    return [
      {
        id: 'total-projects',
        label: 'Total Projects',
        value: s.total_projects,
        delta: 'Active workspace',
        trend: 'neutral',
        icon: 'workspaces',
        accent: 'indigo',
      },
      {
        id: 'dataset-projects',
        label: 'Dataset Projects',
        value: s.total_dataset_projects,
        delta: 'With approved data',
        trend: 'up',
        icon: 'dataset',
        accent: 'cyan',
      },
      {
        id: 'total-items',
        label: 'Uploaded Assets',
        value: s.total_data_items,
        delta: 'Across all projects',
        trend: 'neutral',
        icon: 'perm_media',
        accent: 'violet',
      },
      {
        id: 'pending-data-review',
        label: 'Pending Data QA',
        value: s.pending_data_reviews,
        delta: 'Awaiting admin review',
        trend: s.pending_data_reviews > 0 ? 'down' : 'neutral',
        icon: 'rule_folder',
        accent: 'amber',
      },
      {
        id: 'unannotated',
        label: 'Ready to Annotate',
        value: s.unannotated_items,
        delta: 'Open annotation queue',
        trend: 'neutral',
        icon: 'draw',
        accent: 'indigo',
      },
      {
        id: 'approved-datasets',
        label: 'Approved Assets',
        value: s.approved_dataset_items,
        delta: `${s.pending_annotation_reviews} awaiting final QA`,
        trend: 'up',
        icon: 'task_alt',
        accent: 'emerald',
      },
    ];
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      summary: this.auth.isAdmin() ? this.datasetsService.getDashboardSummary() : of(null),
      activity: this.contributionsService.getMyActivity(),
      projects: this.projectsService.listProjects(),
    }).subscribe({
      next: ({ summary, activity, projects }) => {
        this.summary.set(summary);
        this.myActivity.set(activity);
        this.projects.set(projects);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Service is temporarily unavailable. Please try again.');
        this.toast.error('Failed to load dashboard metrics.');
        this.loading.set(false);
      },
    });
  }

  protected openProject(project: Project): void {
    this.projectAccess.openWithCodeCheck(project, () => {
      void this.router.navigate(['/projects', project.id]);
    });
  }

  protected formatMode(mode: string): string {
    return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected accessLabel(status: string): string {
    switch (status) {
      case 'approved':
        return 'Access approved';
      case 'pending':
        return 'Access pending';
      case 'rejected':
        return 'Access rejected';
      default:
        return 'Admin project';
    }
  }

  protected accessTone(status: string): StatusTone {
    switch (status) {
      case 'approved':
        return 'success';
      case 'pending':
        return 'warning';
      case 'rejected':
        return 'danger';
      default:
        return 'info';
    }
  }
}

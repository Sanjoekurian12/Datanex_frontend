import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';
import { ApiClientService } from '../../core/services/api-client.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ProjectAccessService } from '../../core/services/project-access.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ItemTimelineModalComponent } from '../../shared/components/item-timeline-modal/item-timeline-modal.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { extractApiError } from '../../shared/models/api-response.model';
import { AnnotationBatch, DataItem, Project } from '../../shared/models/platform.model';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { ContributionsService } from '../contributions/contributions.service';
import { ProjectsService } from '../projects/projects.service';

@Component({
  selector: 'dn-annotations-queue',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    MatIconModule,
    PageHeaderComponent,
    StatusBadgeComponent,
    LoadingSkeletonComponent,
    EmptyStateComponent,
    ModalComponent,
    ItemTimelineModalComponent,
    RelativeTimePipe,
  ],
  template: `
    <div class="dn-page dn-fade-in">
      <dn-page-header
        eyebrow="Labeling Studio"
        [title]="selectedProject() ? selectedProject()!.name + ' — Queue' : 'Select a Project'"
        [subtitle]="
          selectedProject()
            ? 'Click any image thumbnail to preview full size, or open it directly in the interactive annotation studio.'
            : 'Choose an approved project first to view its annotation queue and launch the Annotation Studio.'
        "
      >
        @if (selectedProjectId()) {
          @if (!auth.isAdmin() && pendingBatches().length > 0) {
            <button type="button" (click)="batchPopupOpen.set(true)" class="dn-btn dn-btn-primary !bg-amber-600 !border-amber-600 hover:!bg-amber-500">
              <mat-icon class="!text-[16px] !h-4 !w-4">notifications_active</mat-icon>
              Incoming Batches ({{ pendingBatches().length }})
            </button>
          }
          <button type="button" (click)="clearProjectSelection()" class="dn-btn dn-btn-secondary">
            <mat-icon class="!text-[16px] !h-4 !w-4">arrow_back</mat-icon>
            All projects
          </button>
          <button type="button" (click)="refresh()" [disabled]="loading() || itemsLoading()" class="dn-btn dn-btn-secondary">
            <mat-icon class="!text-[16px] !h-4 !w-4">refresh</mat-icon>
            Refresh
          </button>
        } @else {
          @if (!auth.isAdmin() && pendingBatches().length > 0) {
            <button type="button" (click)="batchPopupOpen.set(true)" class="dn-btn dn-btn-primary !bg-amber-600 !border-amber-600 hover:!bg-amber-500">
              <mat-icon class="!text-[16px] !h-4 !w-4">notifications_active</mat-icon>
              Accept Batches ({{ pendingBatches().length }})
            </button>
          }
          <button type="button" (click)="loadProjects()" [disabled]="loading()" class="dn-btn dn-btn-secondary">
            <mat-icon class="!text-[16px] !h-4 !w-4">refresh</mat-icon>
            Refresh
          </button>
        }
      </dn-page-header>

      @if (loading()) {
        <dn-loading-skeleton [count]="4" gridClass="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" />
      } @else if (projectsError()) {
        <dn-empty-state
          icon="error"
          title="Could not load annotation projects"
          [description]="projectsError()"
          actionLabel="Retry"
          (actionClick)="loadProjects()"
        />
      } @else if (projects().length === 0) {
        <dn-empty-state
          icon="lock"
          title="No approved projects available"
          description="Ask an administrator for project access to start annotating."
          actionLabel="Browse projects"
          (actionClick)="goToProjects()"
        />
      } @else if (!selectedProjectId()) {
        <!-- Step 1: Project Selection Table -->
        <div class="dn-card overflow-hidden">
          <div class="dn-table-wrap !border-0 !rounded-none">
            <table class="dn-table min-w-[740px]">
              <thead>
                <tr>
                  <th class="dn-th">Project</th>
                  <th class="dn-th">Mode</th>
                  <th class="dn-th">Label Classes</th>
                  <th class="dn-th">Status</th>
                  <th class="dn-th text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                @for (p of projects(); track p.id) {
                  <tr class="dn-tr group">
                    <td class="dn-td max-w-[280px]">
                      <div class="min-w-0">
                        <button
                          type="button"
                          (click)="selectProject(p)"
                          class="truncate text-left text-sm font-semibold tracking-tight text-[var(--dn-text)] hover:text-indigo-500 transition-colors"
                        >
                          {{ p.name }}
                        </button>
                        <p class="dn-caption mt-0.5 truncate max-w-[250px]">
                          {{ p.description || 'Open this project to inspect pending images and create annotations.' }}
                        </p>
                        @if (!auth.isAdmin() && pendingBatchSummary(p.id); as summary) {
                          <div class="mt-1.5 inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                            <mat-icon class="!text-[13px] !h-3.5 !w-3.5">move_to_inbox</mat-icon>
                            {{ summary.batchCount }} batch(es) · {{ summary.imageCount }} images waiting
                          </div>
                        }
                      </div>
                    </td>
                    <td class="dn-td">
                      <span class="dn-eyebrow !mb-0">{{ formatMode(p.annotation_type) }}</span>
                    </td>
                    <td class="dn-td max-w-[240px]">
                      <div class="flex flex-wrap gap-1">
                        @for (cls of p.classes.slice(0, 3); track cls.id) {
                          <span class="dn-chip !px-2 !py-0.5 !text-[10px] !normal-case">
                            <span class="h-1.5 w-1.5 rounded-full shrink-0" [style.backgroundColor]="cls.color"></span>
                            {{ cls.name }}
                          </span>
                        }
                        @if (p.classes.length > 3) {
                          <span class="dn-chip !px-2 !py-0.5 !text-[10px]">+{{ p.classes.length - 3 }}</span>
                        }
                        @if (p.classes.length === 0) {
                          <span class="dn-muted text-xs">No classes</span>
                        }
                      </div>
                    </td>
                    <td class="dn-td">
                      @if (projectAccess.needsCodeUnlock(p)) {
                        <dn-status-badge label="Code required" tone="warning" />
                      } @else {
                        <dn-status-badge label="Ready" tone="success" />
                      }
                    </td>
                    <td class="dn-td text-right">
                      <button
                        type="button"
                        (click)="selectProject(p)"
                        class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
                      >
                        @if (projectAccess.needsCodeUnlock(p)) {
                          <mat-icon class="!text-[15px] !h-4 !w-4">lock</mat-icon>
                          Unlock &amp; Open
                        } @else {
                          <span>Open Queue</span>
                          <mat-icon class="!text-[15px] !h-4 !w-4">arrow_forward</mat-icon>
                        }
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      } @else {
        <!-- Step 2: Selected Project's Annotation Queue -->
        <div class="dn-card p-4 mb-5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            @if (selectedProject(); as project) {
              <div class="flex flex-wrap items-center gap-2.5">
                <span class="text-sm font-semibold">{{ project.name }}</span>
                <dn-status-badge [label]="formatMode(project.annotation_type)" tone="info" />
                <span class="dn-chip">{{ filteredItems().length }} item{{ filteredItems().length === 1 ? '' : 's' }} in queue</span>
              </div>
            }
            <label class="flex w-full sm:w-auto flex-wrap items-center gap-2">
              <span class="dn-caption shrink-0">Switch project:</span>
              <select
                [ngModel]="selectedProjectId()"
                (ngModelChange)="onProjectChange($event)"
                class="dn-select w-full sm:!w-auto !py-1.5 !text-xs"
              >
                @for (p of projects(); track p.id) {
                  <option [value]="p.id">{{ p.name }}</option>
                }
              </select>
            </label>
          </div>

          @if (!auth.isAdmin() && (acceptedProjectBatches().length > 0 || scopedPendingBatches().length > 0)) {
            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dn-border)] pt-3">
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  (click)="selectedBatchFilter.set('all')"
                  class="dn-btn !px-2.5 !py-1 !text-xs"
                  [class.dn-btn-primary]="selectedBatchFilter() === 'all'"
                  [class.dn-btn-secondary]="selectedBatchFilter() !== 'all'"
                >
                  All Accepted ({{ items().length }})
                </button>
                @for (b of acceptedProjectBatches(); track b.id) {
                  <button
                    type="button"
                    (click)="selectedBatchFilter.set(b.id)"
                    class="dn-btn !px-2.5 !py-1 !text-xs"
                    [class.dn-btn-primary]="selectedBatchFilter() === b.id"
                    [class.dn-btn-secondary]="selectedBatchFilter() !== b.id"
                  >
                    {{ b.title }} ({{ b.unannotated_count + b.in_annotation_count + b.changes_requested_count }}/{{ b.item_count }})
                  </button>
                }
              </div>

              @if (scopedPendingBatches().length > 0) {
                <button
                  type="button"
                  (click)="batchPopupOpen.set(true)"
                  class="dn-btn dn-btn-primary !px-3 !py-1 !text-xs !bg-amber-600 !border-amber-600 hover:!bg-amber-500"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">move_to_inbox</mat-icon>
                  Accept {{ scopedPendingBatches().length }} incoming batch(es)
                </button>
              }
            </div>
          }
        </div>

        @if (selectedProject(); as proj) {
          @if (projectAccess.needsCodeUnlock(proj)) {
            <dn-empty-state
              icon="vpn_key"
              [title]="'Unlock ' + proj.name"
              description="Enter the permanent 4-digit access code issued by your project admin to view and annotate items in this project."
              actionLabel="Enter 4-digit code"
              (actionClick)="unlockSelectedProject()"
            />
          } @else if (itemsLoading()) {
            <dn-loading-skeleton [count]="5" gridClass="grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5" />
          } @else if (itemsError()) {
            <dn-empty-state
              icon="error"
              title="Could not load annotation queue"
              [description]="itemsError()"
              actionLabel="Retry"
              (actionClick)="refresh()"
            />
          } @else if (filteredItems().length === 0) {
            @if (!auth.isAdmin() && scopedPendingBatches().length > 0) {
              <dn-empty-state
                icon="move_to_inbox"
                [title]="scopedPendingBatches().length + ' assigned batch(es) waiting for your acceptance'"
                description="Review and accept the assigned batch popup to unlock those images and start annotating."
                actionLabel="Review & Accept Batch"
                (actionClick)="batchPopupOpen.set(true)"
              />
            } @else {
              <dn-empty-state
                icon="draw"
                title="No items waiting for annotation"
                [description]="
                  auth.isAdmin()
                    ? 'Upload images to this project or approve uploads in Data Review to populate the queue.'
                    : 'You have no accepted assigned images waiting right now. New batches assigned by an admin will pop up here.'
                "
                [actionLabel]="auth.isAdmin() ? 'Open data review' : ''"
                (actionClick)="goToDataReview()"
              />
            }
          } @else {
          <div class="grid grid-cols-2 gap-2.5 sm:gap-3.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            @for (item of filteredItems(); track item.id) {
              <article class="dn-card dn-card-interactive overflow-hidden flex flex-col">
                <div class="group relative h-28 sm:h-32 w-full overflow-hidden bg-slate-950">
                  <button
                    type="button"
                    (click)="previewItem.set(item)"
                    class="block h-full w-full text-left focus:outline-none"
                    title="Click to preview full-size image"
                  >
                    <img
                      [src]="api.resolveAssetUrl(item.file_url)"
                      [alt]="item.file_name"
                      class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div class="pointer-events-none absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 transition-colors flex items-center justify-center">
                      <span class="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 rounded-full bg-slate-900/85 px-2.5 py-1 text-[11px] font-medium text-white border border-white/15">
                        <mat-icon class="!text-[14px] !h-3.5 !w-3.5">zoom_in</mat-icon>
                        Preview
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    (click)="timelineItemId.set(item.id)"
                    class="hidden sm:inline-flex absolute left-2 top-2 z-10 items-center gap-1 rounded-full bg-slate-900/85 hover:bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white border border-white/15 shadow-sm transition-colors"
                    title="View timeline up to current stage"
                    aria-label="View lifecycle timeline"
                  >
                    <mat-icon class="!text-[13px] !h-3.5 !w-3.5">history</mat-icon>
                    Timeline
                  </button>
                  <div class="pointer-events-none absolute right-2 top-2">
                    <dn-status-badge
                      [label]="compactStatus(item.status)"
                      [tone]="item.status === 'changes_requested' ? 'danger' : 'info'"
                    />
                  </div>
                </div>

                <div class="p-3 flex flex-1 flex-col gap-2">
                  <div class="min-w-0">
                    <h3 class="truncate text-xs font-semibold text-[var(--dn-text)]" [title]="item.file_name">
                      {{ item.file_name }}
                    </h3>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {{ item.width }}×{{ item.height }} · {{ item.uploaded_by_name }}
                    </p>
                    @if (item.assignment_batch_title) {
                      <span class="dn-code !text-[10px] inline-block w-fit">{{ item.assignment_batch_title }}</span>
                    }
                    @if (item.annotation_review_note) {
                      <p class="mt-1 truncate text-[11px] text-rose-600 dark:text-rose-400" [title]="item.annotation_review_note">
                        Note: {{ item.annotation_review_note }}
                      </p>
                    }
                  </div>

                  <div class="mt-auto flex items-center gap-1.5 pt-1">
                    <a
                      [routerLink]="['/annotations', item.id]"
                      class="dn-btn dn-btn-primary flex-1 !px-2.5 !py-1.5 !text-xs"
                    >
                      <mat-icon class="!text-[15px] !h-4 !w-4">draw</mat-icon>
                      Annotate
                    </a>
                    <button
                      type="button"
                      (click)="timelineItemId.set(item.id)"
                      class="dn-btn dn-btn-secondary !px-2 !py-1.5 !text-xs"
                      title="View lifecycle timeline & attribution"
                      aria-label="View lifecycle timeline"
                    >
                      <mat-icon class="!text-[15px] !h-4 !w-4">history</mat-icon>
                    </button>
                    @if (canDeleteItem(item)) {
                      <button
                        type="button"
                        (click)="deleteItem(item)"
                        [disabled]="deletingId() === item.id"
                        class="dn-btn dn-btn-danger !px-2 !py-1.5 !text-xs"
                        title="Delete image"
                        aria-label="Delete image"
                      >
                        <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                      </button>
                    }
                  </div>
                </div>
              </article>
            }
          </div>
          }
        }
      }

      <dn-modal
        [open]="previewItem() !== null"
        size="xl"
        [title]="previewItem()?.file_name || 'Image preview'"
        [subtitle]="previewItem() ? previewItem()!.width + '×' + previewItem()!.height + ' · Uploaded by ' + previewItem()!.uploaded_by_name : ''"
        (closed)="previewItem.set(null)"
      >
        @if (previewItem(); as item) {
          <div class="space-y-4">
            <div class="relative rounded-xl overflow-hidden bg-slate-950 border border-[var(--dn-border)] flex items-center justify-center">
              <img
                [src]="api.resolveAssetUrl(item.file_url)"
                [alt]="item.file_name"
                class="max-h-[70vh] w-auto max-w-full object-contain"
              />
              <button
                type="button"
                (click)="timelineItemId.set(item.id)"
                class="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-slate-900/85 hover:bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white border border-white/15 shadow-sm transition-colors"
                title="View timeline up to current stage"
              >
                <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
                Timeline
              </button>
            </div>

            @if (item.annotation_review_note) {
              <div class="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                <strong>Reviewer feedback:</strong> {{ item.annotation_review_note }}
              </div>
            }

            <div class="flex items-center justify-end gap-2">
              <button
                type="button"
                (click)="timelineItemId.set(item.id)"
                class="dn-btn dn-btn-secondary mr-auto"
              >
                <mat-icon class="!text-[16px] !h-4 !w-4">history</mat-icon>
                Timeline
              </button>
              <button type="button" (click)="previewItem.set(null)" class="dn-btn dn-btn-secondary">
                Close
              </button>
              <a
                [routerLink]="['/annotations', item.id]"
                (click)="previewItem.set(null)"
                class="dn-btn dn-btn-primary"
              >
                <mat-icon class="!text-[16px] !h-4 !w-4">draw</mat-icon>
                Open in studio
              </a>
            </div>
          </div>
        }
      </dn-modal>

      <!-- Incoming Assigned Batches Acceptance Popup for Collaborators -->
      <dn-modal
        [open]="batchPopupOpen()"
        size="lg"
        title="Incoming Annotation Batches"
        subtitle="Your project administrator has assigned image batches to you. Accept a batch to begin annotating it."
        (closed)="batchPopupOpen.set(false)"
      >
        <div class="space-y-4">
          @if (pendingBatches().length === 0) {
            <p class="text-sm text-[var(--dn-text-muted)] text-center py-6">
              All assigned batches have been accepted! Select a project to start annotating.
            </p>
          } @else {
            <div class="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              @for (batch of pendingBatches(); track batch.id) {
                <article class="rounded-xl border border-amber-500/35 bg-amber-500/5 p-4 space-y-3">
                  <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="dn-chip !bg-amber-500/15 !text-amber-800 dark:!text-amber-200 !border-amber-500/25 font-mono font-bold">
                          {{ batch.title }}
                        </span>
                        <h3 class="text-sm font-semibold text-[var(--dn-text)]">
                          {{ batch.project_name || 'Project' }}
                        </h3>
                        <dn-status-badge [label]="batch.item_count + ' images'" tone="info" />
                      </div>
                      <p class="text-xs text-[var(--dn-text-muted)] mt-1">
                        Assigned by <strong>{{ batch.assigned_by_name || 'Admin' }}</strong> · {{ batch.created_at | relativeTime }}
                      </p>
                    </div>

                    <button
                      type="button"
                      (click)="acceptAssignedBatch(batch)"
                      [disabled]="acceptingBatchId() === batch.id"
                      class="dn-btn dn-btn-primary !px-3.5 !py-2 !text-xs shrink-0"
                    >
                      <mat-icon class="!text-[16px] !h-4 !w-4">check_circle</mat-icon>
                      {{ acceptingBatchId() === batch.id ? 'Accepting...' : 'Accept Batch & Annotate' }}
                    </button>
                  </div>

                  @if (batch.notes) {
                    <div class="rounded-lg border border-[var(--dn-border)] bg-[var(--dn-surface)] px-3 py-2 text-xs text-[var(--dn-text-muted)]">
                      <strong>Instructions:</strong> {{ batch.notes }}
                    </div>
                  }

                  @if (batch.sample_items.length > 0) {
                    <div class="flex flex-wrap items-center gap-2">
                      @for (sample of batch.sample_items; track sample.id) {
                        <img
                          [src]="api.resolveAssetUrl(sample.file_url)"
                          [alt]="sample.file_name"
                          class="h-12 w-14 rounded-lg border border-[var(--dn-border)] bg-slate-950 object-cover"
                        />
                      }
                      @if (batch.item_count > batch.sample_items.length) {
                        <span class="dn-code !text-[11px]">
                          +{{ batch.item_count - batch.sample_items.length }} more
                        </span>
                      }
                    </div>
                  }
                </article>
              }
            </div>
          }

          <div class="flex justify-end pt-1">
            <button type="button" (click)="batchPopupOpen.set(false)" class="dn-btn dn-btn-secondary">
              Close
            </button>
          </div>
        </div>
      </dn-modal>

      <dn-item-timeline-modal
        [itemId]="timelineItemId()"
        (closed)="timelineItemId.set(null)"
        (itemUpdated)="onTimelineItemUpdated($event)"
        (itemDeleted)="onTimelineItemDeleted($event)"
      />
    </div>
  `,
})
export class AnnotationsComponent implements OnInit {
  private readonly projectsService = inject(ProjectsService);
  private readonly contributionsService = inject(ContributionsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly projectAccess = inject(ProjectAccessService);
  protected readonly auth = inject(AuthService);
  protected readonly api = inject(ApiClientService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  protected readonly loading = signal(true);
  protected readonly itemsLoading = signal(false);
  protected readonly projects = signal<Project[]>([]);
  protected readonly selectedProjectId = signal('');
  protected readonly items = signal<DataItem[]>([]);
  protected readonly myBatches = signal<AnnotationBatch[]>([]);
  protected readonly batchPopupOpen = signal(false);
  protected readonly acceptingBatchId = signal<string | null>(null);
  protected readonly selectedBatchFilter = signal<string>('all');
  protected readonly projectsError = signal('');
  protected readonly itemsError = signal('');
  protected readonly deletingId = signal<string | null>(null);
  protected readonly previewItem = signal<DataItem | null>(null);
  protected readonly timelineItemId = signal<string | null>(null);

  protected readonly pendingBatches = computed(() =>
    this.myBatches().filter((b) => b.status === 'pending_acceptance'),
  );

  protected readonly scopedPendingBatches = computed(() => {
    const pid = this.selectedProjectId();
    return pid ? this.pendingBatches().filter((b) => b.project_id === pid) : this.pendingBatches();
  });

  protected readonly acceptedProjectBatches = computed(() => {
    const pid = this.selectedProjectId();
    return this.myBatches().filter((b) => b.project_id === pid && b.status !== 'pending_acceptance');
  });

  protected readonly filteredItems = computed(() => {
    const bf = this.selectedBatchFilter();
    const list = this.items();
    return bf === 'all' ? list : list.filter((x) => x.assignment_batch_id === bf);
  });

  ngOnInit(): void {
    const queryProjId = this.route.snapshot.queryParamMap.get('projectId') ?? '';
    if (queryProjId) {
      this.selectedProjectId.set(queryProjId);
    }
    this.loadProjects();
    if (!this.auth.isAdmin()) {
      this.loadMyBatches(true);
    }
  }

  protected loadProjects(): void {
    this.loading.set(true);
    this.projectsError.set('');
    this.projectsService.listProjects().subscribe({
      next: (all) => {
        const accessible = all.filter((p) => p.my_access_status === 'approved' || this.auth.isAdmin());
        this.projects.set(accessible);
        const current = this.selectedProjectId();
        if (current && accessible.some((p) => p.id === current)) {
          this.loading.set(false);
          this.loadItems(current);
        } else {
          this.selectedProjectId.set('');
          this.items.set([]);
          this.loading.set(false);
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.projectsError.set(err?.error?.message || 'Projects could not be loaded.');
      },
    });
  }

  protected selectProject(proj: Project): void {
    this.onProjectChange(proj.id);
  }

  protected clearProjectSelection(): void {
    this.selectedProjectId.set('');
    this.items.set([]);
    this.itemsError.set('');
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { projectId: null },
      queryParamsHandling: 'merge',
    });
  }

  protected selectedProject(): Project | null {
    return this.projects().find((project) => project.id === this.selectedProjectId()) ?? null;
  }

  protected onProjectChange(projectId: string): void {
    const proj = this.projects().find((p) => p.id === projectId);
    if (!proj) return;
    if (this.projectAccess.needsCodeUnlock(proj)) {
      this.projectAccess.requestUnlock(proj.id, proj.name, () => {
        this.activateProjectQueue(proj.id);
      });
      return;
    }
    this.activateProjectQueue(proj.id);
  }

  private activateProjectQueue(projectId: string): void {
    this.selectedProjectId.set(projectId);
    this.selectedBatchFilter.set('all');
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { projectId },
      queryParamsHandling: 'merge',
    });
    this.loadItems(projectId);
    if (!this.auth.isAdmin()) {
      this.loadMyBatches(true);
    }
  }

  protected loadMyBatches(autoOpenPopup: boolean): void {
    this.contributionsService.listMyBatches().subscribe({
      next: (batches) => {
        this.myBatches.set(batches);
        if (autoOpenPopup) {
          const pid = this.selectedProjectId();
          const hasPending = pid
            ? batches.some((b) => b.project_id === pid && b.status === 'pending_acceptance')
            : batches.some((b) => b.status === 'pending_acceptance');
          if (hasPending) {
            this.batchPopupOpen.set(true);
          }
        }
      },
      error: () => undefined,
    });
  }

  protected pendingBatchSummary(projectId: string): { batchCount: number; imageCount: number } | null {
    const matching = this.pendingBatches().filter((b) => b.project_id === projectId);
    if (matching.length === 0) return null;
    return {
      batchCount: matching.length,
      imageCount: matching.reduce((acc, b) => acc + b.item_count, 0),
    };
  }

  protected acceptAssignedBatch(batch: AnnotationBatch): void {
    const proj = this.projects().find((p) => p.id === batch.project_id);
    if (proj && this.projectAccess.needsCodeUnlock(proj)) {
      this.projectAccess.requestUnlock(proj.id, proj.name, () => {
        this.executeAcceptBatch(batch);
      });
      return;
    }
    this.executeAcceptBatch(batch);
  }

  private executeAcceptBatch(batch: AnnotationBatch): void {
    this.acceptingBatchId.set(batch.id);
    this.contributionsService.acceptBatch(batch.id).subscribe({
      next: (accepted) => {
        this.acceptingBatchId.set(null);
        this.myBatches.update((prev) => prev.map((b) => (b.id === accepted.id ? accepted : b)));
        this.toast.success(`Accepted ${accepted.title} (${accepted.item_count} images). Ready to annotate!`);
        if (this.pendingBatches().length === 0) {
          this.batchPopupOpen.set(false);
        }
        this.selectedBatchFilter.set(accepted.id);
        this.activateProjectQueue(accepted.project_id);
      },
      error: (err) => {
        this.acceptingBatchId.set(null);
        const apiErr = extractApiError(err);
        if (apiErr.code === 'PROJECT_CODE_REQUIRED') {
          this.projectAccess.lockProject(batch.project_id);
          const proj = this.projects().find((p) => p.id === batch.project_id);
          this.projectAccess.requestUnlock(batch.project_id, proj?.name || batch.project_name || 'Project', () => {
            this.executeAcceptBatch(batch);
          });
          return;
        }
        this.toast.error(apiErr.message || 'Could not accept batch.');
      },
    });
  }

  protected unlockSelectedProject(): void {
    const proj = this.selectedProject();
    if (!proj) return;
    this.projectAccess.requestUnlock(proj.id, proj.name, () => {
      this.loadItems(proj.id);
      if (!this.auth.isAdmin()) this.loadMyBatches(true);
    });
  }

  protected refresh(): void {
    const projectId = this.selectedProjectId();
    if (projectId) this.loadItems(projectId);
    if (!this.auth.isAdmin()) this.loadMyBatches(true);
  }

  protected onTimelineItemUpdated(updated: DataItem): void {
    const queueStatuses = new Set(['unannotated', 'in_annotation', 'changes_requested']);
    if (queueStatuses.has(updated.status)) {
      this.items.update((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      if (this.previewItem()?.id === updated.id) {
        this.previewItem.set(updated);
      }
    } else {
      this.items.update((prev) => prev.filter((x) => x.id !== updated.id));
      if (this.previewItem()?.id === updated.id) {
        this.previewItem.set(null);
      }
    }
  }

  protected onTimelineItemDeleted(itemId: string): void {
    this.items.update((prev) => prev.filter((x) => x.id !== itemId));
    if (this.previewItem()?.id === itemId) {
      this.previewItem.set(null);
    }
  }

  protected goToProjects(): void {
    void this.router.navigate(['/projects']);
  }

  protected goToDataReview(): void {
    void this.router.navigate(['/data-review']);
  }

  private loadItems(projectId: string): void {
    const proj = this.projects().find((p) => p.id === projectId);
    if (proj && this.projectAccess.needsCodeUnlock(proj)) {
      this.items.set([]);
      this.itemsLoading.set(false);
      this.itemsError.set('');
      return;
    }
    this.itemsLoading.set(true);
    this.itemsError.set('');
    this.contributionsService
      .listProjectData(projectId, 'unannotated,in_annotation,changes_requested')
      .subscribe({
        next: (list) => {
          this.items.set(list);
          this.itemsLoading.set(false);
        },
        error: (err) => {
          this.itemsLoading.set(false);
          const apiErr = extractApiError(err);
          if (apiErr.code === 'PROJECT_CODE_REQUIRED' && proj) {
            this.projectAccess.lockProject(proj.id);
            this.unlockSelectedProject();
            return;
          }
          this.itemsError.set(apiErr.message || 'The annotation queue could not be loaded.');
        },
      });
  }

  protected formatMode(mode: string): string {
    return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected compactStatus(status: string): string {
    switch (status) {
      case 'unannotated':
        return 'Ready';
      case 'in_annotation':
        return 'Draft';
      case 'changes_requested':
        return 'Changes';
      default:
        return status.replace(/_/g, ' ');
    }
  }

  protected canDeleteItem(item: DataItem): boolean {
    const user = this.auth.currentUser();
    return Boolean(this.auth.isAdmin() || (user && item.uploaded_by_id === user.id));
  }

  protected deleteItem(item: DataItem): void {
    if (this.deletingId()) return;
    this.confirmDialog.confirm(
      {
        title: 'Delete image?',
        message: `Are you sure you want to permanently delete "${item.file_name}" from the annotation queue?`,
        confirmLabel: 'Delete image',
      },
      () => {
        this.deletingId.set(item.id);
        this.contributionsService.deleteDataItem(item.id).subscribe({
          next: () => {
            this.deletingId.set(null);
            this.items.update((prev) => prev.filter((x) => x.id !== item.id));
          },
          error: (err) => {
            this.deletingId.set(null);
            this.itemsError.set(err?.error?.message || 'Could not delete item.');
          },
        });
      },
    );
  }
}

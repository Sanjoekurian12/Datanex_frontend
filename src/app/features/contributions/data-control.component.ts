import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { ApiClientService } from '../../core/services/api-client.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ItemTimelineModalComponent } from '../../shared/components/item-timeline-modal/item-timeline-modal.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { StatusTone } from '../../shared/models/dashboard.model';
import {
  CollaboratorWorkload,
  DataItem,
  Project,
  UserSummary,
} from '../../shared/models/platform.model';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { ProjectsService } from '../projects/projects.service';
import { ContributionsService } from './contributions.service';

@Component({
  selector: 'dn-data-control',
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
        eyebrow="Governance & Audit"
        title="Data Control Ledger"
        subtitle="Track every uploaded image across projects, see who uploaded, annotated, and reviewed it, and inspect or manage its full timeline."
      >
        <button type="button" (click)="loadLedger()" [disabled]="loading()" class="dn-btn dn-btn-secondary">
          <mat-icon class="!text-[16px] !h-4 !w-4">refresh</mat-icon>
          Refresh
        </button>
      </dn-page-header>

      <section class="dn-card p-4 mb-5">
        <div class="flex flex-wrap items-end gap-3">
          <div class="w-full min-w-0 sm:min-w-[200px] sm:flex-1 max-w-sm">
            <label class="dn-label">Search filename</label>
            <input
              type="search"
              [ngModel]="searchTerm()"
              (ngModelChange)="onSearchChange($event)"
              placeholder="Search image filename..."
              class="dn-input"
            />
          </div>

          <div class="w-full sm:w-52">
            <label class="dn-label">Project</label>
            <select [ngModel]="projectFilter()" (ngModelChange)="onProjectFilter($event)" class="dn-select">
              <option value="">All projects</option>
              @for (p of projects(); track p.id) {
                <option [value]="p.id">{{ p.name }}</option>
              }
            </select>
          </div>

          <div class="w-full sm:w-52">
            <label class="dn-label">Labeller</label>
            <select [ngModel]="annotatorFilter()" (ngModelChange)="onAnnotatorFilter($event)" class="dn-select">
              <option value="">All labellers</option>
              @for (u of users(); track u.id) {
                <option [value]="u.id">{{ u.full_name }} ({{ u.role }})</option>
              }
            </select>
          </div>

          <div class="w-full sm:w-52">
            <label class="dn-label">Pipeline stage</label>
            <select [ngModel]="statusFilter()" (ngModelChange)="onStatusFilter($event)" class="dn-select">
              <option value="all">All stages</option>
              <option value="uploaded">Uploaded (Ready for Review)</option>
              <option value="pending_data_review">Pending Data Review</option>
              <option value="rejected">Rejected</option>
              <option value="unannotated">Unannotated</option>
              <option value="in_annotation">In Annotation</option>
              <option value="pending_annotation_review">Pending Label QA</option>
              <option value="changes_requested">Changes Requested</option>
              <option value="approved_for_dataset">Approved Dataset</option>
            </select>
          </div>

          <span class="dn-chip ml-auto">{{ items().length }} item(s)</span>
        </div>
      </section>

      @if (loading()) {
        <dn-loading-skeleton [count]="4" gridClass="grid-cols-1" />
      } @else if (items().length === 0) {
        <dn-empty-state
          icon="inventory_2"
          title="No matching data items"
          description="No uploaded images match the selected project, stage, or filename filter."
        />
      } @else {
        <!-- Bulk Selection & Actions Toolbar -->
        <section class="dn-card p-3 sm:px-4 mb-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex flex-wrap items-center gap-2.5">
              <label class="inline-flex items-center gap-2 text-xs font-semibold text-[var(--dn-text)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  [checked]="allSelected()"
                  [indeterminate]="someSelected() && !allSelected()"
                  (change)="toggleSelectAll()"
                  [disabled]="bulkBusy()"
                  class="h-4 w-4 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500"
                />
                Select all ({{ items().length }})
              </label>
              <span class="dn-chip !bg-indigo-500/10 !text-indigo-700 dark:!text-indigo-300 !border-indigo-500/20">
                {{ selectedCount() }} selected
              </span>
              @if (selectedCount() > 0) {
                <button
                  type="button"
                  (click)="clearSelected()"
                  [disabled]="bulkBusy()"
                  class="dn-btn dn-btn-ghost !px-2 !py-1 !text-xs"
                >
                  Clear
                </button>
              }
            </div>

            <div class="flex flex-wrap items-center gap-2">
              @if (selectedPendingDataReviewCount() > 0) {
                <button
                  type="button"
                  (click)="bulkReviewData('approve')"
                  [disabled]="bulkBusy()"
                  class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">check_circle</mat-icon>
                  Approve Data QA ({{ selectedPendingDataReviewCount() }})
                </button>
                <button
                  type="button"
                  (click)="bulkReviewData('reject')"
                  [disabled]="bulkBusy()"
                  class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs text-rose-600 dark:text-rose-400"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">cancel</mat-icon>
                  Reject Data QA ({{ selectedPendingDataReviewCount() }})
                </button>
              }

              @if (selectedUploadedS3Count() > 0) {
                <button
                  type="button"
                  (click)="bulkSubmitS3ToReview()"
                  [disabled]="bulkBusy()"
                  class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">fact_check</mat-icon>
                  Send to Data Review ({{ selectedUploadedS3Count() }})
                </button>
              }

              @if (canBulkAssignSelected()) {
                <button
                  type="button"
                  (click)="openBulkAssignModal()"
                  [disabled]="bulkBusy()"
                  class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">assignment_ind</mat-icon>
                  Assign ({{ selectedUnassignedCount() }})
                </button>
              }

              <button
                type="button"
                (click)="bulkDeleteSelected()"
                [disabled]="selectedCount() === 0 || bulkBusy()"
                class="dn-btn dn-btn-danger !px-3 !py-1.5 !text-xs"
              >
                <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                Delete selected ({{ selectedCount() }})
              </button>
            </div>
          </div>

          @if (selectedCount() > 0) {
            <div class="flex flex-wrap items-center gap-2 border-t border-[var(--dn-border)] pt-3">
              <span class="text-xs font-medium text-[var(--dn-text-muted)]">Move stage:</span>
              <select
                [ngModel]="bulkStageTarget()"
                (ngModelChange)="bulkStageTarget.set($event)"
                [disabled]="bulkBusy()"
                class="dn-select !w-48 !py-1.5 !text-xs"
              >
                <option value="pending_data_review">Pending Data Review</option>
                <option value="unannotated">Unannotated Queue</option>
                <option value="changes_requested">Send for Rework (Changes Requested)</option>
                <option value="rejected">Rejected (Locked)</option>
              </select>
              <input
                type="text"
                [ngModel]="bulkActionNote()"
                (ngModelChange)="bulkActionNote.set($event)"
                [disabled]="bulkBusy()"
                placeholder="Optional audit note for selected items..."
                class="dn-input !w-full sm:!w-64 !py-1.5 !text-xs"
              />
              <button
                type="button"
                (click)="applyBulkStageOverride()"
                [disabled]="bulkBusy()"
                class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
              >
                {{ bulkBusy() ? 'Applying...' : 'Apply stage (' + selectedCount() + ')' }}
              </button>
            </div>
          }
        </section>

        <!-- Mobile Card Ledger -->
        <div class="space-y-3 md:hidden">
          @for (item of items(); track item.id) {
            <article
              class="dn-card p-3.5 space-y-3 transition-shadow"
              [class.ring-2]="isSelected(item.id)"
              [class.ring-indigo-500/40]="isSelected(item.id)"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="flex min-w-0 flex-1 items-center gap-2.5">
                  <input
                    type="checkbox"
                    [checked]="isSelected(item.id)"
                    (change)="toggleSelected(item.id)"
                    [disabled]="bulkBusy()"
                    [aria-label]="'Select ' + item.file_name"
                    class="h-4 w-4 shrink-0 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    (click)="timelineItemId.set(item.id)"
                    class="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <img
                      [src]="api.resolveAssetUrl(item.file_url)"
                      [alt]="item.file_name"
                      class="h-12 w-16 shrink-0 rounded-lg object-cover bg-slate-950 border border-[var(--dn-border)]"
                    />
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold">{{ item.file_name }}</p>
                      <p class="truncate text-xs text-[var(--dn-text-muted)]">
                        {{ item.project_name }} · {{ item.width }}×{{ item.height }}
                      </p>
                    </div>
                  </button>
                </div>
                <dn-status-badge [label]="formatStatus(item.status)" [tone]="statusTone(item.status)" />
              </div>

              <div class="grid grid-cols-2 gap-2 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-2.5 text-[11px]">
                <div class="min-w-0">
                  <span class="block text-[var(--dn-text-subtle)]">Uploaded By</span>
                  <span class="block truncate font-medium">{{ item.uploaded_by_name }}</span>
                </div>
                <div class="min-w-0">
                  <span class="block text-[var(--dn-text-subtle)]">Labeller</span>
                  <span class="block truncate font-medium">{{ item.annotated_by_name || '—' }}</span>
                </div>
                <div class="min-w-0">
                  <span class="block text-[var(--dn-text-subtle)]">Data Reviewer</span>
                  <span class="block truncate font-medium">{{ item.data_reviewed_by_name || '—' }}</span>
                </div>
                <div class="min-w-0">
                  <span class="block text-[var(--dn-text-subtle)]">Label Reviewer</span>
                  <span class="block truncate font-medium">{{ item.annotation_reviewed_by_name || '—' }}</span>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span class="text-[11px] text-[var(--dn-text-muted)]">Updated {{ item.updated_at | relativeTime }}</span>
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    (click)="timelineItemId.set(item.id)"
                    class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs"
                  >
                    <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
                    Timeline
                  </button>
                  @if (canAnnotate(item)) {
                    <a
                      [routerLink]="['/annotations', item.id]"
                      class="dn-btn dn-btn-primary !px-2.5 !py-1 !text-xs"
                    >
                      Annotate
                    </a>
                  }
                  <button
                    type="button"
                    (click)="deleteItem(item)"
                    [disabled]="deletingId() === item.id"
                    class="dn-btn dn-btn-danger !px-2 !py-1 !text-xs"
                    aria-label="Delete permanently"
                  >
                    <mat-icon class="!text-[14px] !h-3.5 !w-3.5">delete_outline</mat-icon>
                  </button>
                </div>
              </div>
            </article>
          }
        </div>

        <div class="hidden md:block dn-card overflow-hidden">
          <div class="dn-table-wrap !border-0 !rounded-none">
            <table class="dn-table">
              <thead>
                <tr>
                  <th class="dn-th !w-10">
                    <input
                      type="checkbox"
                      [checked]="allSelected()"
                      [indeterminate]="someSelected() && !allSelected()"
                      (change)="toggleSelectAll()"
                      [disabled]="bulkBusy()"
                      aria-label="Select all ledger items"
                      class="h-4 w-4 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                  </th>
                  <th class="dn-th">Image</th>
                  <th class="dn-th">Project</th>
                  <th class="dn-th">Stage</th>
                  <th class="dn-th">Uploaded By</th>
                  <th class="dn-th">Data Reviewer</th>
                  <th class="dn-th">Labeller</th>
                  <th class="dn-th">Label Reviewer</th>
                  <th class="dn-th">Updated</th>
                  <th class="dn-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--dn-border)]">
                @for (item of items(); track item.id) {
                  <tr class="dn-tr" [class.bg-indigo-500/5]="isSelected(item.id)">
                    <td class="dn-td !w-10">
                      <input
                        type="checkbox"
                        [checked]="isSelected(item.id)"
                        (change)="toggleSelected(item.id)"
                        [disabled]="bulkBusy()"
                        [aria-label]="'Select ' + item.file_name"
                        class="h-4 w-4 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    </td>
                    <td class="dn-td">
                      <button
                        type="button"
                        (click)="timelineItemId.set(item.id)"
                        class="flex items-center gap-3 text-left group"
                      >
                        <img
                          [src]="api.resolveAssetUrl(item.file_url)"
                          [alt]="item.file_name"
                          class="h-10 w-14 shrink-0 rounded-md object-cover bg-slate-950 border border-[var(--dn-border)]"
                        />
                        <div class="min-w-0">
                          <p class="font-medium text-sm truncate max-w-[180px] group-hover:text-indigo-500">
                            {{ item.file_name }}
                          </p>
                          <p class="text-[11px] font-mono text-slate-400">{{ item.width }}×{{ item.height }}</p>
                        </div>
                      </button>
                    </td>
                    <td class="dn-td text-xs font-medium">{{ item.project_name }}</td>
                    <td class="dn-td">
                      <dn-status-badge [label]="formatStatus(item.status)" [tone]="statusTone(item.status)" />
                    </td>
                    <td class="dn-td text-xs">{{ item.uploaded_by_name }}</td>
                    <td class="dn-td text-xs text-slate-500 dark:text-slate-400">
                      {{ item.data_reviewed_by_name || '—' }}
                    </td>
                    <td class="dn-td text-xs font-medium">
                      {{ item.annotated_by_name || '—' }}
                    </td>
                    <td class="dn-td text-xs text-slate-500 dark:text-slate-400">
                      {{ item.annotation_reviewed_by_name || '—' }}
                    </td>
                    <td class="dn-td text-xs text-slate-400">{{ item.updated_at | relativeTime }}</td>
                    <td class="dn-td text-right">
                      <div class="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          (click)="timelineItemId.set(item.id)"
                          class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs"
                          title="View full lifecycle timeline"
                        >
                          <mat-icon class="!text-[15px] !h-4 !w-4">history</mat-icon>
                          Timeline
                        </button>
                        @if (canAnnotate(item)) {
                          <a
                            [routerLink]="['/annotations', item.id]"
                            class="dn-btn dn-btn-primary !px-2.5 !py-1 !text-xs"
                          >
                            Annotate
                          </a>
                        }
                        <button
                          type="button"
                          (click)="deleteItem(item)"
                          [disabled]="deletingId() === item.id"
                          class="dn-btn dn-btn-danger !px-2 !py-1 !text-xs"
                          title="Delete permanently"
                        >
                          <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <dn-modal
        [open]="assignModalOpen()"
        title="Assign Selected Images to Collaborator"
        [subtitle]="'Send ' + selectedUnassignedCount() + ' selected unannotated image(s) as a named annotation batch.'"
        (closed)="closeAssignModal()"
      >
        <form (ngSubmit)="submitBulkAssign()" class="space-y-4">
          @if (assignLoadingCollaborators()) {
            <p class="dn-caption">Loading approved collaborators for project...</p>
          } @else if (assignCollaborators().length === 0) {
            <div class="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              No approved collaborators found for this project yet. Grant access in Project Access first.
            </div>
          } @else {
            <div>
              <label class="dn-label">Select Collaborator</label>
              <select
                [(ngModel)]="assignTargetUserId"
                name="assignTargetUserId"
                [disabled]="assignSubmitting()"
                class="dn-select"
              >
                @for (collab of assignCollaborators(); track collab.user_id) {
                  <option [value]="collab.user_id">
                    {{ collab.full_name }} ({{ collab.email }}) · Active {{ collab.active_images }}
                  </option>
                }
              </select>
            </div>
            <div>
              <label class="dn-label">Batch Notes (optional)</label>
              <input
                type="text"
                [(ngModel)]="assignNotes"
                name="assignNotes"
                [disabled]="assignSubmitting()"
                placeholder="Instructions for annotator..."
                class="dn-input"
              />
            </div>
          }

          @if (assignError()) {
            <p class="text-xs text-rose-600 dark:text-rose-400">{{ assignError() }}</p>
          }

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-[var(--dn-border)]">
            <button type="button" (click)="closeAssignModal()" [disabled]="assignSubmitting()" class="dn-btn dn-btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              [disabled]="assignSubmitting() || assignCollaborators().length === 0 || !assignTargetUserId"
              class="dn-btn dn-btn-primary"
            >
              {{ assignSubmitting() ? 'Assigning...' : 'Assign ' + selectedUnassignedCount() + ' image(s)' }}
            </button>
          </div>
        </form>
      </dn-modal>

      <dn-item-timeline-modal
        [itemId]="timelineItemId()"
        (closed)="timelineItemId.set(null)"
        (itemUpdated)="onItemUpdated($event)"
        (itemDeleted)="onItemDeleted($event)"
      />
    </div>
  `,
})
export class DataControlComponent implements OnInit {
  private readonly contributionsService = inject(ContributionsService);
  private readonly projectsService = inject(ProjectsService);
  protected readonly api = inject(ApiClientService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  protected readonly loading = signal(true);
  protected readonly projects = signal<Project[]>([]);
  protected readonly users = signal<UserSummary[]>([]);
  protected readonly items = signal<DataItem[]>([]);
  protected readonly searchTerm = signal('');
  protected readonly projectFilter = signal('');
  protected readonly annotatorFilter = signal('');
  protected readonly statusFilter = signal('all');
  protected readonly timelineItemId = signal<string | null>(null);
  protected readonly deletingId = signal<string | null>(null);
  protected readonly selectedIds = signal<Set<string>>(new Set());
  protected readonly bulkBusy = signal(false);
  protected readonly bulkStageTarget = signal<'pending_data_review' | 'unannotated' | 'changes_requested' | 'rejected'>('unannotated');
  protected readonly bulkActionNote = signal('');
  protected readonly assignModalOpen = signal(false);
  protected readonly assignLoadingCollaborators = signal(false);
  protected readonly assignCollaborators = signal<CollaboratorWorkload[]>([]);
  protected readonly assignSubmitting = signal(false);
  protected readonly assignError = signal('');
  protected assignTargetUserId = '';
  protected assignNotes = '';

  protected readonly selectedItems = computed(() => {
    const sel = this.selectedIds();
    return this.items().filter((i) => sel.has(i.id));
  });

  protected readonly selectedCount = computed(() => this.selectedItems().length);

  protected readonly allSelected = computed(() => {
    const list = this.items();
    const sel = this.selectedIds();
    return list.length > 0 && list.every((i) => sel.has(i.id));
  });

  protected readonly someSelected = computed(() => {
    const sel = this.selectedIds();
    return this.items().some((i) => sel.has(i.id));
  });

  protected readonly selectedPendingDataReviewCount = computed(
    () => this.selectedItems().filter((i) => i.status === 'pending_data_review').length,
  );

  protected readonly selectedUploadedS3Count = computed(
    () => this.selectedItems().filter((i) => i.status === 'uploaded').length,
  );

  protected readonly selectedUnassignedItems = computed(() =>
    this.selectedItems().filter((i) => i.status === 'unannotated' && !i.assigned_to_id),
  );

  protected readonly selectedUnassignedCount = computed(() => this.selectedUnassignedItems().length);

  protected readonly canBulkAssignSelected = computed(() => {
    const sel = this.selectedItems();
    if (sel.length === 0 || sel.length !== this.selectedUnassignedItems().length) return false;
    const projectIds = new Set(sel.map((i) => i.project_id));
    return projectIds.size === 1;
  });

  ngOnInit(): void {
    this.projectsService.listProjects().subscribe({
      next: (list) => this.projects.set(list),
      error: () => undefined,
    });
    this.projectsService.listUsers().subscribe({
      next: (list) => this.users.set(list),
      error: () => undefined,
    });
    this.loadLedger();
  }

  protected loadLedger(): void {
    this.loading.set(true);
    this.contributionsService
      .listLedger({
        project_id: this.projectFilter() || undefined,
        annotator_id: this.annotatorFilter() || undefined,
        status: this.statusFilter(),
        search: this.searchTerm().trim() || undefined,
      })
      .subscribe({
        next: (list) => {
          this.items.set(list);
          this.selectedIds.update((prev) => {
            const valid = new Set(list.map((i) => i.id));
            const next = new Set<string>();
            for (const id of prev) {
              if (valid.has(id)) next.add(id);
            }
            return next;
          });
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected onSearchChange(val: string): void {
    this.searchTerm.set(val);
    this.loadLedger();
  }

  protected onProjectFilter(val: string): void {
    this.projectFilter.set(val);
    this.loadLedger();
  }

  protected onAnnotatorFilter(val: string): void {
    this.annotatorFilter.set(val);
    this.loadLedger();
  }

  protected onStatusFilter(val: string): void {
    this.statusFilter.set(val);
    this.loadLedger();
  }

  protected canAnnotate(item: DataItem): boolean {
    return item.status === 'unannotated' || item.status === 'in_annotation' || item.status === 'changes_requested';
  }

  protected deleteItem(item: DataItem): void {
    if (this.deletingId()) return;
    this.confirmDialog.confirm(
      {
        title: 'Delete image permanently?',
        message: `Are you sure you want to permanently delete "${item.file_name}" and all associated annotations?`,
        confirmLabel: 'Delete image',
      },
      () => {
        this.deletingId.set(item.id);
        this.contributionsService.deleteDataItem(item.id).subscribe({
          next: () => {
            this.deletingId.set(null);
            this.items.update((prev) => prev.filter((x) => x.id !== item.id));
            this.toast.success(`"${item.file_name}" deleted.`);
          },
          error: (err) => {
            this.deletingId.set(null);
            this.toast.error(err?.error?.message || 'Delete failed.');
          },
        });
      },
    );
  }

  protected onItemUpdated(updated: DataItem): void {
    this.items.update((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
  }

  protected onItemDeleted(itemId: string): void {
    this.items.update((prev) => prev.filter((x) => x.id !== itemId));
    this.selectedIds.update((prev) => {
      const next = new Set(prev);
      next.delete(itemId);
      return next;
    });
  }

  protected isSelected(itemId: string): boolean {
    return this.selectedIds().has(itemId);
  }

  protected toggleSelected(itemId: string): void {
    this.selectedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  }

  protected toggleSelectAll(): void {
    const list = this.items();
    if (this.allSelected()) {
      this.selectedIds.set(new Set());
    } else {
      this.selectedIds.set(new Set(list.map((i) => i.id)));
    }
  }

  protected clearSelected(): void {
    this.selectedIds.set(new Set());
  }

  protected bulkReviewData(action: 'approve' | 'reject'): void {
    if (this.bulkBusy()) return;
    const targetIds = this.selectedItems()
      .filter((i) => i.status === 'pending_data_review')
      .map((i) => i.id);
    if (targetIds.length === 0) return;

    this.bulkBusy.set(true);
    this.contributionsService.bulkReviewDataItems(targetIds, action, this.bulkActionNote()).subscribe({
      next: (res) => {
        const updatedMap = new Map(res.items.map((it) => [it.id, it]));
        this.items.update((prev) => prev.map((i) => updatedMap.get(i.id) ?? i));
        this.selectedIds.set(new Set());
        this.bulkActionNote.set('');
        this.bulkBusy.set(false);
        this.toast.success(
          action === 'approve'
            ? `Approved ${res.processed_count} item(s) into Unannotated queue.`
            : `Rejected ${res.processed_count} item(s).`,
        );
      },
      error: (err) => {
        this.bulkBusy.set(false);
        this.toast.error(err?.error?.message || 'Bulk Data QA action failed.');
      },
    });
  }

  protected bulkSubmitS3ToReview(): void {
    if (this.bulkBusy()) return;
    const targetIds = this.selectedItems()
      .filter((i) => i.status === 'uploaded')
      .map((i) => i.id);
    if (targetIds.length === 0) return;

    this.confirmDialog.confirm(
      {
        title: 'Submit selected images to Data Review?',
        message: `Are you sure you want to submit ${targetIds.length} selected image(s) to Admin Data Review?`,
        confirmLabel: `Submit ${targetIds.length} image(s)`,
        cancelLabel: 'Cancel',
        tone: 'primary',
      },
      () => {
        this.bulkBusy.set(true);
        this.contributionsService.submitForDataReview(targetIds).subscribe({
          next: (res) => {
            const updatedMap = new Map(res.items.map((it) => [it.id, it]));
            this.items.update((prev) => prev.map((i) => updatedMap.get(i.id) ?? i));
            this.selectedIds.set(new Set());
            this.bulkBusy.set(false);
            this.toast.success(`Submitted ${res.processed_count} image(s) to Data Review.`);
          },
          error: (err) => {
            this.bulkBusy.set(false);
            this.toast.error(err?.error?.message || 'Bulk submit to Data Review failed.');
          },
        });
      },
    );
  }

  protected applyBulkStageOverride(): void {
    if (this.bulkBusy()) return;
    const targetIds = this.selectedItems().map((i) => i.id);
    if (targetIds.length === 0) return;

    this.bulkBusy.set(true);
    this.contributionsService
      .bulkOverrideStatus(targetIds, this.bulkStageTarget(), this.bulkActionNote())
      .subscribe({
        next: (res) => {
          const updatedMap = new Map(res.items.map((it) => [it.id, it]));
          this.items.update((prev) => prev.map((i) => updatedMap.get(i.id) ?? i));
          this.selectedIds.set(new Set());
          this.bulkActionNote.set('');
          this.bulkBusy.set(false);
          this.toast.success(`Moved ${res.processed_count} item(s) to ${this.formatStatus(this.bulkStageTarget())}.`);
        },
        error: (err) => {
          this.bulkBusy.set(false);
          this.toast.error(err?.error?.message || 'Bulk status override failed.');
        },
      });
  }

  protected bulkDeleteSelected(): void {
    if (this.bulkBusy()) return;
    const targetIds = this.selectedItems().map((i) => i.id);
    if (targetIds.length === 0) return;

    this.confirmDialog.confirm(
      {
        title: `Delete ${targetIds.length} image(s) permanently?`,
        message: `Are you sure you want to permanently delete ${targetIds.length} selected image(s) from the project storage and associated annotations?`,
        confirmLabel: `Delete ${targetIds.length} image(s)`,
      },
      () => {
        this.bulkBusy.set(true);
        this.contributionsService.bulkDeleteDataItems(targetIds).subscribe({
          next: (res) => {
            const removed = new Set(targetIds);
            this.items.update((prev) => prev.filter((x) => !removed.has(x.id)));
            this.selectedIds.set(new Set());
            this.bulkBusy.set(false);
            this.toast.success(`Deleted ${res.deleted_count} item(s) permanently.`);
          },
          error: (err) => {
            this.bulkBusy.set(false);
            this.toast.error(err?.error?.message || 'Bulk delete failed.');
          },
        });
      },
    );
  }

  protected openBulkAssignModal(): void {
    const sel = this.selectedUnassignedItems();
    if (sel.length === 0) return;
    const projectId = sel[0].project_id;
    this.assignError.set('');
    this.assignNotes = '';
    this.assignTargetUserId = '';
    this.assignCollaborators.set([]);
    this.assignModalOpen.set(true);
    this.assignLoadingCollaborators.set(true);

    this.contributionsService.getProjectAssignments(projectId).subscribe({
      next: (overview) => {
        this.assignCollaborators.set(overview.collaborators);
        if (overview.collaborators.length > 0) {
          this.assignTargetUserId = overview.collaborators[0].user_id;
        }
        this.assignLoadingCollaborators.set(false);
      },
      error: (err) => {
        this.assignLoadingCollaborators.set(false);
        this.assignError.set(err?.error?.message || 'Could not load project collaborators.');
      },
    });
  }

  protected closeAssignModal(): void {
    if (this.assignSubmitting()) return;
    this.assignModalOpen.set(false);
    this.assignError.set('');
  }

  protected submitBulkAssign(): void {
    const sel = this.selectedUnassignedItems();
    if (sel.length === 0 || !this.assignTargetUserId || this.assignSubmitting()) return;
    const projectId = sel[0].project_id;

    this.assignSubmitting.set(true);
    this.assignError.set('');
    this.contributionsService
      .assignBatch(projectId, {
        assignee_id: this.assignTargetUserId,
        count: sel.length,
        item_ids: sel.map((i) => i.id),
        notes: this.assignNotes.trim() || undefined,
      })
      .subscribe({
        next: (batch) => {
          this.assignSubmitting.set(false);
          this.assignModalOpen.set(false);
          this.selectedIds.set(new Set());
          this.toast.success(`Assigned ${sel.length} image(s) in ${batch.title} to ${batch.assignee_name}.`);
          this.loadLedger();
        },
        error: (err) => {
          this.assignSubmitting.set(false);
          this.assignError.set(err?.error?.message || 'Failed to assign selected images.');
        },
      });
  }

  protected formatStatus(status: string): string {
    return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected statusTone(status: string): StatusTone {
    switch (status) {
      case 'approved_for_dataset':
        return 'success';
      case 'pending_data_review':
      case 'pending_annotation_review':
        return 'warning';
      case 'rejected':
      case 'changes_requested':
        return 'danger';
      case 'uploaded':
      case 'unannotated':
      case 'in_annotation':
        return 'info';
      default:
        return 'neutral';
    }
  }
}

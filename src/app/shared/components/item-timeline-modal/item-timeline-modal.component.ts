import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/auth/auth.service';
import { ApiClientService } from '../../../core/services/api-client.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { ProjectAccessService } from '../../../core/services/project-access.service';
import { ToastService } from '../../../core/services/toast.service';
import { ContributionsService } from '../../../features/contributions/contributions.service';
import { ProjectsService } from '../../../features/projects/projects.service';
import { StatusTone } from '../../models/dashboard.model';
import { extractApiError } from '../../models/api-response.model';
import { DataItem, DataItemEvent, DataItemTimeline } from '../../models/platform.model';
import { RelativeTimePipe } from '../../pipes/relative-time.pipe';
import { ModalComponent } from '../modal/modal.component';
import { StatusBadgeComponent } from '../status-badge/status-badge.component';

@Component({
  selector: 'dn-item-timeline-modal',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    MatIconModule,
    ModalComponent,
    StatusBadgeComponent,
    RelativeTimePipe,
  ],
  template: `
    <dn-modal
      [open]="itemId() !== null"
      size="xl"
      [title]="timeline()?.data_item?.file_name || 'Image Lifecycle & Audit Timeline'"
      [subtitle]="
        timeline()
          ? (timeline()!.data_item.project_name || 'Project') +
            ' · ' +
            timeline()!.data_item.width +
            '×' +
            timeline()!.data_item.height +
            ' · Timeline up to ' +
            formatStatus(timeline()!.data_item.status) +
            ' (' +
            timeline()!.events.length +
            ' event(s))'
          : 'Loading audit history...'
      "
      (closed)="closed.emit()"
    >
      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-400">Loading image timeline...</div>
      } @else if (unlockRequired(); as target) {
        <div class="mx-auto max-w-md rounded-2xl border border-indigo-500/30 bg-[var(--dn-surface-subtle)] p-5 sm:p-6 text-center space-y-4 my-2">
          <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
            <mat-icon class="!text-[24px] !h-6 !w-6">vpn_key</mat-icon>
          </div>
          <div>
            <h3 class="text-base font-semibold text-[var(--dn-text)]">Unlock {{ target.projectName }}</h3>
            <p class="dn-caption mt-1">
              Enter the permanent 4-digit project access code issued by your administrator to view this image timeline.
            </p>
          </div>
          @if (unlockError()) {
            <div class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {{ unlockError() }}
            </div>
          }
          <form (ngSubmit)="submitUnlockCode()" class="space-y-3">
            <input
              type="text"
              name="timelineAccessCode"
              [(ngModel)]="accessCodeInput"
              inputmode="numeric"
              maxlength="4"
              autocomplete="off"
              placeholder="0000"
              class="dn-input text-center font-mono text-xl font-bold tracking-[0.45em]"
            />
            <button
              type="submit"
              [disabled]="unlocking()"
              class="dn-btn dn-btn-primary w-full"
            >
              <mat-icon class="!text-[16px] !h-4 !w-4">lock_open</mat-icon>
              {{ unlocking() ? 'Verifying...' : 'Unlock & View Timeline' }}
            </button>
          </form>
        </div>
      } @else if (error()) {
        <div class="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-300">
          {{ error() }}
        </div>
      } @else if (timeline(); as tl) {
        <div class="mb-5 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3.5">
          <div class="flex items-center justify-between gap-2 mb-2.5">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Pipeline Progress Up To Current Stage
            </span>
            <dn-status-badge [label]="formatStatus(tl.data_item.status)" [tone]="statusTone(tl.data_item.status)" />
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
            @for (step of stageSteps(tl.data_item.status); track step.label; let idx = $index) {
              <div
                class="rounded-lg border px-2.5 py-2 text-xs flex items-center gap-2 transition-colors"
                [class]="stepCardClass(step.state)"
              >
                <span class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold" [class]="stepBadgeClass(step.state)">
                  @if (step.state === 'done') {
                    ✓
                  } @else {
                    {{ idx + 1 }}
                  }
                </span>
                <span class="truncate font-medium">{{ step.label }}</span>
              </div>
            }
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Left: Image Preview + Attribution Summary + Admin Controls -->
          <div class="lg:col-span-5 space-y-4">
            <div class="rounded-xl overflow-hidden bg-slate-950 border border-[var(--dn-border)] flex items-center justify-center">
              <img
                [src]="api.resolveAssetUrl(tl.data_item.file_url)"
                [alt]="tl.data_item.file_name"
                class="max-h-64 w-auto max-w-full object-contain"
              />
            </div>

            <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4 space-y-3 text-xs">
              <div class="flex items-center justify-between">
                <span class="font-semibold uppercase tracking-wider text-slate-500">Current Stage</span>
                <dn-status-badge [label]="formatStatus(tl.data_item.status)" [tone]="statusTone(tl.data_item.status)" />
              </div>

              <div class="space-y-2 border-t border-[var(--dn-border)] pt-3">
                <div class="flex justify-between gap-2">
                  <span class="text-slate-400">Uploaded by</span>
                  <span class="font-medium text-right">{{ tl.data_item.uploaded_by_name }}</span>
                </div>
                <div class="flex justify-between gap-2">
                  <span class="text-slate-400">Data reviewed by</span>
                  <span class="font-medium text-right">{{ tl.data_item.data_reviewed_by_name || 'Pending / Not yet' }}</span>
                </div>
                <div class="flex justify-between gap-2">
                  <span class="text-slate-400">Annotated by</span>
                  <span class="font-medium text-right">{{ tl.data_item.annotated_by_name || 'Not annotated yet' }}</span>
                </div>
                <div class="flex justify-between gap-2">
                  <span class="text-slate-400">Label reviewed by</span>
                  <span class="font-medium text-right">{{ tl.data_item.annotation_reviewed_by_name || 'Pending / Not yet' }}</span>
                </div>
              </div>
            </div>

            @if (auth.isAdmin()) {
              <div class="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-3">
                <p class="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                  Admin Data Control
                </p>
                <div class="grid grid-cols-1 gap-2">
                  <select [(ngModel)]="overrideTarget" class="dn-select !py-1.5 !text-xs">
                    <option value="unannotated">Move to Unannotated Queue</option>
                    <option value="changes_requested">Send for Rework (Changes Requested)</option>
                    <option value="pending_data_review">Move to Data Review</option>
                    <option value="rejected">Mark as Rejected (Locked)</option>
                  </select>
                  <input
                    type="text"
                    [(ngModel)]="overrideNote"
                    placeholder="Reason for stage change (logged to timeline)..."
                    class="dn-input !py-1.5 !text-xs"
                  />
                  <div class="flex flex-wrap gap-2">
                    <button
                      type="button"
                      (click)="applyStatusOverride(tl.data_item)"
                      [disabled]="busy()"
                      class="dn-btn dn-btn-primary flex-1 !py-1.5 !text-xs"
                    >
                      Apply stage
                    </button>
                    @if (canOpenStudio(tl.data_item)) {
                      <a
                        [routerLink]="['/annotations', tl.data_item.id]"
                        (click)="closed.emit()"
                        class="dn-btn dn-btn-secondary !py-1.5 !text-xs"
                      >
                        Annotate
                      </a>
                    }
                    <button
                      type="button"
                      (click)="deleteItem(tl.data_item)"
                      [disabled]="busy()"
                      class="dn-btn dn-btn-danger !px-2.5 !py-1.5 !text-xs"
                      title="Delete permanently"
                    >
                      <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                    </button>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Right: Chronological Timeline -->
          <div class="lg:col-span-7 space-y-3">
            <div class="flex items-center justify-between">
              <h4 class="text-sm font-semibold">Activity Timeline</h4>
              <span class="dn-chip">Oldest → Latest</span>
            </div>

            <ol class="relative border-l border-[var(--dn-border)] ml-2.5 sm:ml-3 space-y-4 pl-4 sm:pl-5 lg:max-h-[58vh] lg:overflow-y-auto lg:pr-2">
              @for (ev of tl.events; track ev.id) {
                <li class="relative">
                  <span
                    class="absolute -left-[23px] sm:-left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ring-4 ring-[var(--dn-surface)]"
                    [class]="dotColor(ev.event_type)"
                  ></span>

                  <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3 space-y-1.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-xs font-semibold text-[var(--dn-text)]">{{ ev.summary }}</span>
                      <span class="text-[11px] text-slate-400" [title]="ev.created_at | date: 'medium'">
                        {{ ev.created_at | relativeTime }}
                      </span>
                    </div>

                    <div class="flex flex-wrap items-center gap-2 text-xs">
                      <span class="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-300">
                        <mat-icon class="!text-[14px] !h-3.5 !w-3.5">person</mat-icon>
                        {{ ev.actor_name || 'User' }}
                      </span>
                      <span class="dn-chip !px-2 !py-0 !text-[10px] capitalize">{{ ev.actor_role }}</span>
                      @if (ev.from_status || ev.to_status) {
                        <span class="font-mono text-[10px] text-slate-400">
                          {{ ev.from_status ? formatStatus(ev.from_status) + ' → ' : '' }}{{ formatStatus(ev.to_status || '') }}
                        </span>
                      }
                    </div>

                    @if (ev.details) {
                      <p class="text-xs text-slate-500 dark:text-slate-400 break-words">{{ ev.details }}</p>
                    }
                    <p class="text-[10px] font-mono text-slate-400">{{ ev.created_at | date: 'MMM d, y, h:mm:ss a' }}</p>
                  </div>
                </li>
              }
            </ol>
          </div>
        </div>
      }
    </dn-modal>
  `,
})
export class ItemTimelineModalComponent {
  private readonly contributionsService = inject(ContributionsService);
  private readonly projectsService = inject(ProjectsService);
  private readonly projectAccess = inject(ProjectAccessService);
  protected readonly api = inject(ApiClientService);
  protected readonly auth = inject(AuthService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  readonly itemId = input<string | null>(null);
  readonly closed = output<void>();
  readonly itemUpdated = output<DataItem>();
  readonly itemDeleted = output<string>();

  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly timeline = signal<DataItemTimeline | null>(null);
  protected readonly unlockRequired = signal<{ projectId: string; projectName: string } | null>(null);
  protected readonly unlocking = signal(false);
  protected readonly unlockError = signal('');

  protected accessCodeInput = '';
  protected overrideTarget: 'pending_data_review' | 'unannotated' | 'changes_requested' | 'rejected' = 'unannotated';
  protected overrideNote = '';

  constructor() {
    effect(() => {
      const id = this.itemId();
      if (!id) {
        this.timeline.set(null);
        this.error.set('');
        this.unlockRequired.set(null);
        this.unlockError.set('');
        this.accessCodeInput = '';
        return;
      }
      this.fetchTimeline(id);
    });
  }

  private fetchTimeline(id: string): void {
    this.loading.set(true);
    this.error.set('');
    this.unlockRequired.set(null);
    this.unlockError.set('');
    this.contributionsService.getTimeline(id).subscribe({
      next: (res) => {
        this.timeline.set(res);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const apiErr = extractApiError(err);
        if (apiErr.code === 'PROJECT_CODE_REQUIRED' && apiErr.details?.project_id) {
          this.projectAccess.lockProject(apiErr.details.project_id);
          this.unlockRequired.set({
            projectId: apiErr.details.project_id,
            projectName: apiErr.details.project_name || 'Project',
          });
          return;
        }
        this.error.set(apiErr.message || 'Could not load timeline.');
      },
    });
  }

  protected submitUnlockCode(): void {
    const target = this.unlockRequired();
    const id = this.itemId();
    if (!target || !id || this.unlocking()) return;
    const code = this.accessCodeInput.trim();
    if (!/^\d{4}$/.test(code)) {
      this.unlockError.set('Please enter a valid 4-digit numeric access code.');
      return;
    }

    this.unlocking.set(true);
    this.unlockError.set('');
    this.projectsService.verifyAccessCode(target.projectId, code).subscribe({
      next: (res) => {
        this.unlocking.set(false);
        this.accessCodeInput = '';
        this.projectAccess.storeUnlock(target.projectId, res.unlock_token);
        this.unlockRequired.set(null);
        this.toast.success(`Unlocked ${target.projectName}`);
        this.fetchTimeline(id);
      },
      error: (err) => {
        this.unlocking.set(false);
        const apiErr = extractApiError(err);
        this.unlockError.set(apiErr.message || 'Invalid 4-digit project access code.');
      },
    });
  }

  protected applyStatusOverride(item: DataItem): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.contributionsService.overrideStatus(item.id, this.overrideTarget, this.overrideNote).subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.overrideNote = '';
        this.toast.success('Image stage updated.');
        this.itemUpdated.emit(updated);
        this.fetchTimeline(item.id);
      },
      error: (err) => {
        this.busy.set(false);
        this.toast.error(err?.error?.message || 'Could not update stage.');
      },
    });
  }

  protected deleteItem(item: DataItem): void {
    if (this.busy()) return;
    this.confirmDialog.confirm(
      {
        title: 'Delete image permanently?',
        message: `Are you sure you want to permanently delete "${item.file_name}" along with its annotations and timeline history?`,
        confirmLabel: 'Delete image',
      },
      () => {
        this.busy.set(true);
        this.contributionsService.deleteDataItem(item.id).subscribe({
          next: () => {
            this.busy.set(false);
            this.toast.success(`"${item.file_name}" deleted.`);
            this.itemDeleted.emit(item.id);
            this.closed.emit();
          },
          error: (err) => {
            this.busy.set(false);
            this.toast.error(err?.error?.message || 'Could not delete item.');
          },
        });
      },
    );
  }

  protected canOpenStudio(item: DataItem): boolean {
    if (this.auth.isAdmin()) {
      return item.status !== 'uploaded' && item.status !== 'pending_data_review' && item.status !== 'rejected';
    }
    return item.status === 'unannotated' || item.status === 'in_annotation' || item.status === 'changes_requested';
  }

  protected stageSteps(status: string): Array<{ label: string; state: 'done' | 'current' | 'rejected' | 'pending' }> {
    const order = [
      { key: 'upload', label: 'Uploaded' },
      { key: 'data_qa', label: 'Data QA' },
      { key: 'annotate', label: 'Annotate' },
      { key: 'label_qa', label: 'Label QA' },
      { key: 'dataset', label: 'Dataset' },
    ];
    let currentIdx = 0;
    let isRejected = false;
    switch (status) {
      case 'uploaded':
        currentIdx = 0;
        break;
      case 'pending_data_review':
        currentIdx = 1;
        break;
      case 'rejected':
        currentIdx = 1;
        isRejected = true;
        break;
      case 'unannotated':
      case 'in_annotation':
        currentIdx = 2;
        break;
      case 'changes_requested':
        currentIdx = 2;
        isRejected = true;
        break;
      case 'pending_annotation_review':
        currentIdx = 3;
        break;
      case 'approved_for_dataset':
        currentIdx = 4;
        break;
    }
    return order.map((step, idx) => {
      if (status === 'approved_for_dataset') {
        return { label: step.label, state: 'done' };
      }
      if (idx < currentIdx) return { label: step.label, state: 'done' };
      if (idx === currentIdx) return { label: step.label, state: isRejected ? 'rejected' : 'current' };
      return { label: step.label, state: 'pending' };
    });
  }

  protected stepCardClass(state: 'done' | 'current' | 'rejected' | 'pending'): string {
    switch (state) {
      case 'done':
        return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
      case 'current':
        return 'border-indigo-500/45 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300';
      case 'rejected':
        return 'border-rose-500/45 bg-rose-500/10 text-rose-700 dark:text-rose-300';
      default:
        return 'border-[var(--dn-border)] bg-[var(--dn-surface)] text-slate-400 opacity-60';
    }
  }

  protected stepBadgeClass(state: 'done' | 'current' | 'rejected' | 'pending'): string {
    switch (state) {
      case 'done':
        return 'bg-emerald-500 text-white';
      case 'current':
        return 'bg-indigo-500 text-white';
      case 'rejected':
        return 'bg-rose-500 text-white';
      default:
        return 'bg-slate-200 dark:bg-slate-800 text-slate-500';
    }
  }

  protected dotColor(eventType: string): string {
    switch (eventType) {
      case 'uploaded':
        return 'bg-indigo-500';
      case 'data_approved':
      case 'annotation_approved':
        return 'bg-emerald-500';
      case 'data_rejected':
      case 'annotation_rejected':
      case 'annotation_changes_requested':
        return 'bg-rose-500';
      case 'annotation_submitted':
        return 'bg-amber-500';
      case 'admin_annotation_edited':
        return 'bg-violet-500';
      default:
        return 'bg-cyan-500';
    }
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

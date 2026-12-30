import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin } from 'rxjs';
import { ApiClientService } from '../../core/services/api-client.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ItemTimelineModalComponent } from '../../shared/components/item-timeline-modal/item-timeline-modal.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { AnnotationRecord, PendingAnnotationReviewItem, Point2D, Project } from '../../shared/models/platform.model';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { AnnotationsService } from '../annotations/annotations.service';
import { ProjectsService } from '../projects/projects.service';

interface AnnotatorGroup {
  annotatorId: string;
  name: string;
  count: number;
  labelCount: number;
  batchCount: number;
  latestAt: string;
}

interface ReviewBatchGroup {
  batchId: string;
  batchNumber: number;
  title: string;
  assignedAt: string;
  latestAt: string;
  count: number;
  labelCount: number;
}

@Component({
  selector: 'dn-reviews',
  standalone: true,
  imports: [
    DatePipe,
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
        eyebrow="Quality Control"
        title="Annotation QA Review"
        subtitle="Select a project and annotator to inspect submitted labels and approve items into Datasets."
      >
        @if (selectedProjectId()) {
          <button type="button" (click)="goBack()" class="dn-btn dn-btn-secondary">
            <mat-icon class="!text-[16px] !h-4 !w-4">arrow_back</mat-icon>
            {{ selectedBatchId() ? 'Back to batches' : selectedAnnotatorId() ? 'Back to annotators' : 'All projects' }}
          </button>
        }
        <button type="button" (click)="loadPending()" [disabled]="loading()" class="dn-btn dn-btn-secondary">
          <mat-icon class="!text-[16px] !h-4 !w-4">refresh</mat-icon>
          Refresh queue
        </button>
      </dn-page-header>

      @if (selectedProject(); as proj) {
        <nav class="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[var(--dn-text-muted)]" aria-label="Annotation review breadcrumb">
          <button type="button" (click)="clearSelection()" class="font-medium hover:text-[var(--dn-accent)]">
            Projects
          </button>
          <mat-icon class="!text-[14px] !h-3.5 !w-3.5">chevron_right</mat-icon>
          <button
            type="button"
            (click)="selectProject(proj.id)"
            class="font-medium hover:text-[var(--dn-accent)]"
            [class.text-[var(--dn-text)]]="!selectedAnnotatorId()"
          >
            {{ proj.name }}
          </button>
          @if (selectedAnnotator(); as annotator) {
            <mat-icon class="!text-[14px] !h-3.5 !w-3.5">chevron_right</mat-icon>
            <button
              type="button"
              (click)="selectAnnotator(annotator.annotatorId)"
              class="font-medium hover:text-[var(--dn-accent)]"
              [class.text-[var(--dn-text)]]="!selectedBatchId()"
            >
              {{ annotator.name }}
            </button>
          }
          @if (selectedBatchGroup(); as batch) {
            <mat-icon class="!text-[14px] !h-3.5 !w-3.5">chevron_right</mat-icon>
            <span class="font-semibold text-[var(--dn-text)]">{{ batch.title }}</span>
          }
        </nav>
      }

      @if (feedback()) {
        <div
          class="mb-5 rounded-xl border px-4 py-3 text-sm"
          [class.border-emerald-500/30]="feedbackTone() === 'success'"
          [class.bg-emerald-500/10]="feedbackTone() === 'success'"
          [class.text-emerald-700]="feedbackTone() === 'success'"
          [class.dark:text-emerald-300]="feedbackTone() === 'success'"
          [class.border-rose-500/30]="feedbackTone() === 'error'"
          [class.bg-rose-500/10]="feedbackTone() === 'error'"
          [class.text-rose-700]="feedbackTone() === 'error'"
          [class.dark:text-rose-300]="feedbackTone() === 'error'"
          role="status"
        >
          {{ feedback() }}
        </div>
      }

      @if (loading()) {
        <dn-loading-skeleton [count]="3" gridClass="grid-cols-1" />
      } @else if (loadError()) {
        <dn-empty-state
          icon="error"
          title="Could not load annotation reviews"
          [description]="loadError()"
          actionLabel="Retry"
          (actionClick)="loadPending()"
        />
      } @else if (!selectedProjectId()) {
        @if (projectSummaries().length === 0) {
          <dn-empty-state
            icon="workspaces"
            title="No projects available"
            description="Create a project first before reviewing submitted annotations."
          />
        } @else {
          <div class="dn-card overflow-hidden">
            <div class="dn-table-wrap !border-0 !rounded-none">
              <table class="dn-table min-w-[640px]">
                <thead>
                  <tr>
                    <th class="dn-th">Project</th>
                    <th class="dn-th">Mode</th>
                    <th class="dn-th">Annotators</th>
                    <th class="dn-th">Pending QA</th>
                    <th class="dn-th text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  @for (entry of projectSummaries(); track entry.project.id) {
                    <tr class="dn-tr">
                      <td class="dn-td">
                        <button
                          type="button"
                          (click)="selectProject(entry.project.id)"
                          class="text-left text-sm font-semibold hover:text-[var(--dn-accent)] transition-colors"
                        >
                          {{ entry.project.name }}
                        </button>
                      </td>
                      <td class="dn-td">
                        <span class="dn-eyebrow !mb-0">{{ formatMode(entry.project.annotation_type) }}</span>
                      </td>
                      <td class="dn-td text-xs text-[var(--dn-text-muted)]">
                        {{ entry.annotatorCount }} {{ entry.annotatorCount === 1 ? 'annotator' : 'annotators' }} waiting
                      </td>
                      <td class="dn-td">
                        <dn-status-badge
                          [label]="entry.pendingCount + ' pending'"
                          [tone]="entry.pendingCount > 0 ? 'warning' : 'neutral'"
                        />
                      </td>
                      <td class="dn-td text-right">
                        <button
                          type="button"
                          (click)="selectProject(entry.project.id)"
                          class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
                        >
                          Open queue
                          <mat-icon class="!text-[15px] !h-4 !w-4">arrow_forward</mat-icon>
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      } @else if (!selectedAnnotatorId()) {
        @if (annotatorGroups().length === 0) {
          <dn-empty-state
            icon="fact_check"
            title="No pending annotations in this project"
            description="All submitted annotations in this project have already been reviewed."
            actionLabel="Back to all projects"
            (actionClick)="clearSelection()"
          />
        } @else {
          <div class="dn-card overflow-hidden">
            <div class="dn-card-header">
              <div>
                <h2 class="dn-card-title">Annotators awaiting QA review</h2>
                <p class="dn-card-subtitle">Select an annotator to inspect and approve their submitted image labels.</p>
              </div>
              <span class="dn-chip">{{ annotatorGroups().length }} annotator(s)</span>
            </div>
            <div class="divide-y divide-[var(--dn-border)]">
              @for (group of annotatorGroups(); track group.annotatorId) {
                <button
                  type="button"
                  (click)="selectAnnotator(group.annotatorId)"
                  class="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 text-left transition-colors hover:bg-[var(--dn-surface-subtle)]"
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-xs font-bold text-cyan-700 dark:text-cyan-300">
                      {{ initials(group.name) }}
                    </span>
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold">{{ group.name }}</p>
                      <p class="dn-caption truncate">
                        {{ group.batchCount }} batch(es) · {{ group.labelCount }} total label(s) · Latest {{ group.latestAt | relativeTime }}
                      </p>
                    </div>
                  </div>
                  <div class="flex items-center gap-3 shrink-0">
                    <dn-status-badge [label]="group.count + ' image(s)'" tone="warning" />
                    <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-[var(--dn-text-muted)]">chevron_right</mat-icon>
                  </div>
                </button>
              }
            </div>
          </div>
        }
      } @else if (!selectedBatchId()) {
        @if (annotatorBatches().length === 0) {
          <dn-empty-state
            icon="fact_check"
            title="All annotations reviewed"
            description="There are no remaining pending annotation reviews for this annotator in the selected project."
            actionLabel="Back to annotators"
            (actionClick)="selectAnnotator(null)"
          />
        } @else {
          <div class="dn-card overflow-hidden">
            <div class="dn-card-header">
              <div>
                <h2 class="dn-card-title">Assigned Batches in {{ selectedAnnotator()?.name }}'s Queue</h2>
                <p class="dn-card-subtitle">Select a batch to review and approve its submitted images separately from other batches.</p>
              </div>
              <span class="dn-chip">{{ annotatorBatches().length }} batch(es)</span>
            </div>
            <div class="dn-table-wrap !border-0 !rounded-none">
              <table class="dn-table min-w-[680px]">
                <thead>
                  <tr>
                    <th class="dn-th">Batch</th>
                    <th class="dn-th">Assigned Date</th>
                    <th class="dn-th">Last Submitted</th>
                    <th class="dn-th">Pending QA</th>
                    <th class="dn-th text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  @for (batch of annotatorBatches(); track batch.batchId) {
                    <tr class="dn-tr">
                      <td class="dn-td">
                        <button
                          type="button"
                          (click)="selectBatch(batch.batchId)"
                          class="text-left text-sm font-semibold text-[var(--dn-text)] hover:text-[var(--dn-accent)] transition-colors"
                        >
                          {{ batch.title }}
                        </button>
                      </td>
                      <td class="dn-td text-xs text-[var(--dn-text-muted)]">
                        @if (batch.assignedAt) {
                          {{ batch.assignedAt | date: 'MMM d, y · h:mm a' }}
                        } @else {
                          Direct submission
                        }
                      </td>
                      <td class="dn-td text-xs text-[var(--dn-text-muted)]">
                        {{ batch.latestAt | relativeTime }}
                      </td>
                      <td class="dn-td">
                        <div class="flex flex-wrap items-center gap-2">
                          <dn-status-badge [label]="batch.count + ' image(s)'" tone="warning" />
                          <span class="dn-caption dn-data-value">{{ batch.labelCount }} label(s)</span>
                        </div>
                      </td>
                      <td class="dn-td text-right">
                        <button
                          type="button"
                          (click)="selectBatch(batch.batchId)"
                          class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
                        >
                          Open batch
                          <mat-icon class="!text-[15px] !h-4 !w-4">arrow_forward</mat-icon>
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      } @else if (scopedItems().length === 0) {
        <dn-empty-state
          icon="fact_check"
          title="All annotations in this batch reviewed"
          description="There are no remaining pending items in this batch."
          actionLabel="Back to batches"
          (actionClick)="selectedBatchId.set(null)"
        />
      } @else {
        <div class="space-y-3">
          <div class="dn-card p-3 sm:px-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div class="flex flex-wrap items-center gap-2.5">
              <label class="inline-flex items-center gap-2 text-xs font-semibold text-[var(--dn-text)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  [checked]="allScopedSelected()"
                  [indeterminate]="someScopedSelected() && !allScopedSelected()"
                  (change)="toggleSelectAll()"
                  [disabled]="bulkPending() !== null"
                  class="h-4 w-4 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500"
                />
                Select all ({{ scopedItems().length }})
              </label>
              <span class="dn-chip !bg-indigo-500/10 !text-indigo-700 dark:!text-indigo-300 !border-indigo-500/20">
                {{ selectedCount() }} selected
              </span>
              @if (selectedCount() > 0) {
                <button
                  type="button"
                  (click)="clearSelectedIds()"
                  [disabled]="bulkPending() !== null"
                  class="dn-btn dn-btn-ghost !px-2 !py-1 !text-xs"
                >
                  Clear
                </button>
              }
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <input
                type="text"
                [ngModel]="bulkNote()"
                (ngModelChange)="bulkNote.set($event)"
                [disabled]="bulkPending() !== null"
                placeholder="Bulk QA note..."
                class="dn-input !w-full sm:!w-48 !py-1.5 !text-xs"
              />
              <button
                type="button"
                (click)="bulkReview('approve')"
                [disabled]="selectedCount() === 0 || bulkPending() !== null"
                class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
              >
                @if (bulkPending() === 'approve') {
                  Approving {{ selectedCount() }}...
                } @else {
                  Approve ({{ selectedCount() }})
                }
              </button>
              <button
                type="button"
                (click)="bulkReview('request_changes')"
                [disabled]="selectedCount() === 0 || bulkPending() !== null"
                class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs text-amber-700 dark:text-amber-300 border-amber-500/40"
                title="Send back to annotator for rework"
              >
                @if (bulkPending() === 'request_changes') {
                  Sending {{ selectedCount() }}...
                } @else {
                  Rework ({{ selectedCount() }})
                }
              </button>
              <button
                type="button"
                (click)="bulkReview('reject')"
                [disabled]="selectedCount() === 0 || bulkPending() !== null"
                class="dn-btn dn-btn-danger !px-3 !py-1.5 !text-xs"
                title="Reject permanently without rework unless reopened by an admin"
              >
                @if (bulkPending() === 'reject') {
                  Rejecting {{ selectedCount() }}...
                } @else {
                  Reject ({{ selectedCount() }})
                }
              </button>
            </div>
          </div>

          <div class="space-y-2.5">
          @for (item of scopedItems(); track item.data_item.id) {
            <article
              class="dn-card dn-card-interactive px-3.5 py-3 sm:px-4 transition-shadow"
              [class.ring-2]="isSelected(item.data_item.id)"
              [class.ring-indigo-500/40]="isSelected(item.data_item.id)"
            >
              <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <!-- Checkbox + Thumbnail + Info -->
                <div class="flex min-w-0 flex-1 items-start sm:items-center gap-3">
                  <input
                    type="checkbox"
                    [checked]="isSelected(item.data_item.id)"
                    (change)="toggleSelected(item.data_item.id)"
                    [disabled]="bulkPending() !== null || !!isPending(item.data_item.id)"
                    [aria-label]="'Select ' + item.data_item.file_name"
                    class="mt-1 sm:mt-0 h-4 w-4 shrink-0 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    (click)="inspectedItem.set(item)"
                    class="group relative h-14 w-20 sm:h-16 sm:w-24 shrink-0 overflow-hidden rounded-lg border border-[var(--dn-border)] bg-slate-950 focus:outline-none"
                    title="Click to inspect full-size annotated image"
                  >
                    <img
                      [src]="api.resolveAssetUrl(item.data_item.file_url)"
                      [alt]="item.data_item.file_name"
                      class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      loading="lazy"
                    />
                    <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" class="pointer-events-none absolute inset-0 h-full w-full">
                      @for (ann of item.annotations; track ann.id) {
                        @if (ann.geometry.bbox; as b) {
                          <rect
                            [attr.x]="b.x * 1000"
                            [attr.y]="b.y * 1000"
                            [attr.width]="b.width * 1000"
                            [attr.height]="b.height * 1000"
                            [attr.stroke]="ann.class_color"
                            [attr.fill]="ann.class_color + '24'"
                            stroke-width="2"
                            vector-effect="non-scaling-stroke"
                          />
                        }
                        @if (ann.geometry.polygon && ann.geometry.polygon.length >= 3) {
                          <polygon
                            [attr.points]="toSvgPoints(ann.geometry.polygon)"
                            [attr.stroke]="ann.class_color"
                            [attr.fill]="ann.class_color + '35'"
                            stroke-width="2"
                            vector-effect="non-scaling-stroke"
                          />
                        }
                        @if (ann.geometry.keypoints && ann.geometry.keypoints.length > 0) {
                          @for (kp of ann.geometry.keypoints; track $index) {
                            <circle
                              [attr.cx]="kp.x * 1000"
                              [attr.cy]="kp.y * 1000"
                              r="12"
                              [attr.fill]="ann.class_color"
                              stroke="#ffffff"
                              stroke-width="3"
                            />
                          }
                        }
                      }
                    </svg>
                    <span class="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/0 opacity-0 transition-all group-hover:bg-slate-950/45 group-hover:opacity-100">
                      <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-white">zoom_in</mat-icon>
                    </span>
                  </button>

                  <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        {{ item.data_item.project_name || 'Project' }}
                      </span>
                      <span class="text-slate-300 dark:text-slate-600">·</span>
                      <h3 class="truncate text-sm font-semibold text-[var(--dn-text)]" [title]="item.data_item.file_name">
                        {{ item.data_item.file_name }}
                      </h3>
                      <dn-status-badge label="Pending QA" tone="warning" />
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>{{ item.data_item.updated_at | relativeTime }}</span>
                      <span>·</span>
                      <span class="font-mono text-[11px]">{{ item.annotations.length }} label(s):</span>
                      @for (ann of item.annotations.slice(0, 3); track ann.id) {
                        <span class="dn-chip !px-2 !py-0.5 !text-[11px] !normal-case !tracking-normal">
                          <span class="h-1.5 w-1.5 rounded-full" [style.backgroundColor]="ann.class_color"></span>
                          {{ ann.class_name }}
                        </span>
                      }
                      @if (item.annotations.length > 3) {
                        <span class="dn-chip !px-2 !py-0.5 !text-[11px]">+{{ item.annotations.length - 3 }}</span>
                      }
                    </div>
                  </div>
                </div>

                <!-- Compact Actions Row -->
                <div class="flex flex-wrap items-center gap-2 lg:shrink-0">
                  <input
                    type="text"
                    [ngModel]="notes[item.data_item.id] || ''"
                    (ngModelChange)="setNote(item.data_item.id, $event)"
                    [disabled]="!!isPending(item.data_item.id)"
                    placeholder="Feedback note..."
                    class="dn-input !w-full sm:!w-44 !py-1.5 !text-xs"
                  />
                  <button
                    type="button"
                    (click)="timelineItemId.set(item.data_item.id)"
                    class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                    title="View lifecycle timeline & attribution"
                  >
                    <mat-icon class="!text-[15px] !h-4 !w-4">history</mat-icon>
                    Timeline
                  </button>
                  <button
                    type="button"
                    (click)="inspectedItem.set(item)"
                    class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                    title="Inspect full size"
                  >
                    <mat-icon class="!text-[15px] !h-4 !w-4">visibility</mat-icon>
                    Inspect
                  </button>
                  <a
                    [routerLink]="['/annotations', item.data_item.id]"
                    [queryParams]="{ returnTo: 'reviews', projectId: selectedProjectId(), annotatorId: selectedAnnotatorId(), batchId: selectedBatchId() }"
                    class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                    title="Edit or refine these annotations in Annotation Studio"
                  >
                    <mat-icon class="!text-[15px] !h-4 !w-4">edit</mat-icon>
                    Edit
                  </a>
                  <button
                    type="button"
                    (click)="review(item.data_item.id, 'approve')"
                    [disabled]="!!isPending(item.data_item.id)"
                    class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
                  >
                    @if (isPending(item.data_item.id) === 'approve') { Approving... } @else { Approve }
                  </button>
                  <button
                    type="button"
                    (click)="review(item.data_item.id, 'request_changes')"
                    [disabled]="!!isPending(item.data_item.id)"
                    class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs text-amber-700 dark:text-amber-300 border-amber-500/40"
                    title="Send back to annotator for rework"
                  >
                    @if (isPending(item.data_item.id) === 'request_changes') { Sending... } @else { Rework }
                  </button>
                  <button
                    type="button"
                    (click)="review(item.data_item.id, 'reject')"
                    [disabled]="!!isPending(item.data_item.id)"
                    class="dn-btn dn-btn-danger !px-3 !py-1.5 !text-xs"
                    title="Reject without rework (locked unless reopened by an admin)"
                  >
                    @if (isPending(item.data_item.id) === 'reject') { Rejecting... } @else { Reject }
                  </button>
                </div>
              </div>
            </article>
          }
          </div>
        </div>
      }

      <!-- Full-Size Detailed Review Modal -->
      <dn-modal
        [open]="inspectedItem() !== null"
        size="xl"
        [title]="inspectedItem()?.data_item?.file_name || 'Annotation Inspection'"
        [subtitle]="
          inspectedItem()
            ? (inspectedItem()!.data_item.project_name || 'Project') +
              ' · ' +
              inspectedItem()!.data_item.width +
              '×' +
              inspectedItem()!.data_item.height +
              ' · ' +
              inspectedItem()!.annotations.length +
              ' submitted label(s)'
            : ''
        "
        (closed)="inspectedItem.set(null)"
      >
        @if (inspectedItem(); as item) {
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div class="lg:col-span-8 rounded-xl bg-slate-950 p-2 flex items-center justify-center border border-[var(--dn-border)]">
              <div class="relative inline-block max-w-full">
                <img
                  [src]="api.resolveAssetUrl(item.data_item.file_url)"
                  [alt]="item.data_item.file_name"
                  class="block max-h-[62vh] w-auto max-w-full rounded-lg"
                />
                <button
                  type="button"
                  (click)="timelineItemId.set(item.data_item.id)"
                  class="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-slate-900/85 hover:bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white border border-white/15 shadow-sm transition-colors"
                  title="View timeline up to current stage"
                >
                  <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
                  Timeline
                </button>
                <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" class="pointer-events-none absolute inset-0 h-full w-full">
                  @for (ann of item.annotations; track ann.id) {
                    @if (ann.geometry.bbox; as b) {
                      <rect
                        [attr.x]="b.x * 1000"
                        [attr.y]="b.y * 1000"
                        [attr.width]="b.width * 1000"
                        [attr.height]="b.height * 1000"
                        [attr.stroke]="ann.class_color"
                        [attr.fill]="ann.class_color + '24'"
                        stroke-width="3"
                        vector-effect="non-scaling-stroke"
                      />
                      <rect
                        [attr.x]="b.x * 1000"
                        [attr.y]="Math.max(0, b.y * 1000 - 24)"
                        width="136"
                        height="24"
                        [attr.fill]="ann.class_color"
                      />
                      <text
                        [attr.x]="b.x * 1000 + 6"
                        [attr.y]="Math.max(16, b.y * 1000 - 7)"
                        fill="#ffffff"
                        font-size="14"
                        font-family="monospace"
                      >
                        {{ ann.class_name }}
                      </text>
                    }
                    @if (ann.geometry.polygon && ann.geometry.polygon.length >= 3) {
                      <polygon
                        [attr.points]="toSvgPoints(ann.geometry.polygon)"
                        [attr.stroke]="ann.class_color"
                        [attr.fill]="ann.class_color + '35'"
                        stroke-width="3"
                        vector-effect="non-scaling-stroke"
                      />
                    }
                    @if (ann.geometry.keypoints && ann.geometry.keypoints.length > 0) {
                      @for (kp of ann.geometry.keypoints; track $index; let idx = $index) {
                        <circle
                          [attr.cx]="kp.x * 1000"
                          [attr.cy]="kp.y * 1000"
                          r="7"
                          [attr.fill]="ann.class_color"
                          stroke="#ffffff"
                          stroke-width="2"
                        />
                        <text
                          [attr.x]="kp.x * 1000 + 10"
                          [attr.y]="kp.y * 1000 + 4"
                          fill="#ffffff"
                          font-size="13"
                          font-family="monospace"
                        >
                          {{ ann.class_name }}#{{ idx + 1 }}
                        </text>
                      }
                    }
                  }
                </svg>
              </div>
            </div>

            <div class="lg:col-span-4 space-y-4">
              <div>
                <p class="dn-label mb-2">Submitted Labels ({{ item.annotations.length }})</p>
                <div class="max-h-60 space-y-2 overflow-y-auto pr-1">
                  @for (ann of item.annotations; track ann.id) {
                    <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-2.5 text-xs space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="inline-flex items-center gap-2 font-semibold">
                          <span class="h-2.5 w-2.5 rounded-full" [style.backgroundColor]="ann.class_color"></span>
                          {{ ann.class_name }}
                        </span>
                        <span class="font-mono text-[10px] text-slate-400">{{ formatMode(ann.mode) }}</span>
                      </div>
                      <p class="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {{ formatGeometry(ann) }}
                      </p>
                      @if (ann.notes) {
                        <p class="text-[11px] text-slate-400">Note: {{ ann.notes }}</p>
                      }
                    </div>
                  }
                </div>
              </div>

              <label class="block">
                <span class="dn-label">Reviewer feedback</span>
                <input
                  type="text"
                  [ngModel]="notes[item.data_item.id] || ''"
                  (ngModelChange)="setNote(item.data_item.id, $event)"
                  [disabled]="!!isPending(item.data_item.id)"
                  placeholder="Optional note for the annotator..."
                  class="dn-input"
                />
              </label>

              <div class="grid grid-cols-2 gap-2">
                <a
                  [routerLink]="['/annotations', item.data_item.id]"
                  [queryParams]="{ returnTo: 'reviews', projectId: selectedProjectId(), annotatorId: selectedAnnotatorId(), batchId: selectedBatchId() }"
                  (click)="inspectedItem.set(null)"
                  class="dn-btn dn-btn-secondary col-span-2"
                  title="Edit or fix annotations directly in Annotation Studio"
                >
                  <mat-icon class="!text-[16px] !h-4 !w-4">edit</mat-icon>
                  Edit in Studio
                </a>
                <button
                  type="button"
                  (click)="review(item.data_item.id, 'approve')"
                  [disabled]="!!isPending(item.data_item.id)"
                  class="dn-btn dn-btn-primary !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
                >
                  @if (isPending(item.data_item.id) === 'approve') { Approving... } @else { Approve }
                </button>
                <button
                  type="button"
                  (click)="review(item.data_item.id, 'request_changes')"
                  [disabled]="!!isPending(item.data_item.id)"
                  class="dn-btn dn-btn-secondary text-amber-700 dark:text-amber-300 border-amber-500/40"
                  title="Send back to annotator for rework"
                >
                  @if (isPending(item.data_item.id) === 'request_changes') { Sending... } @else { Rework }
                </button>
                <button
                  type="button"
                  (click)="review(item.data_item.id, 'reject')"
                  [disabled]="!!isPending(item.data_item.id)"
                  class="dn-btn dn-btn-danger"
                  title="Reject without rework (locked unless reopened by admin)"
                >
                  @if (isPending(item.data_item.id) === 'reject') { Rejecting... } @else { Reject (No Rework) }
                </button>
                <button
                  type="button"
                  (click)="timelineItemId.set(item.data_item.id)"
                  class="dn-btn dn-btn-secondary"
                >
                  <mat-icon class="!text-[16px] !h-4 !w-4">history</mat-icon>
                  Timeline
                </button>
              </div>
            </div>
          </div>
        }
      </dn-modal>

      <dn-item-timeline-modal
        [itemId]="timelineItemId()"
        (closed)="timelineItemId.set(null)"
        (itemUpdated)="onTimelineChanged($event.id)"
        (itemDeleted)="onTimelineChanged($event)"
      />
    </div>
  `,
})
export class ReviewsComponent implements OnInit {
  private readonly annotationsService = inject(AnnotationsService);
  private readonly projectsService = inject(ProjectsService);
  private readonly route = inject(ActivatedRoute);
  protected readonly api = inject(ApiClientService);
  private readonly toast = inject(ToastService);
  protected readonly Math = Math;

  protected readonly loading = signal(true);
  protected readonly projects = signal<Project[]>([]);
  protected readonly items = signal<PendingAnnotationReviewItem[]>([]);
  protected readonly selectedProjectId = signal<string | null>(null);
  protected readonly selectedAnnotatorId = signal<string | null>(null);
  protected readonly selectedBatchId = signal<string | null>(null);
  protected readonly inspectedItem = signal<PendingAnnotationReviewItem | null>(null);
  protected readonly timelineItemId = signal<string | null>(null);
  protected readonly feedback = signal('');
  protected readonly feedbackTone = signal<'success' | 'error'>('success');
  protected readonly loadError = signal('');
  protected readonly pendingAction = signal<Record<string, 'approve' | 'request_changes' | 'reject' | null>>({});
  protected readonly selectedIds = signal<Set<string>>(new Set());
  protected readonly bulkPending = signal<'approve' | 'request_changes' | 'reject' | null>(null);
  protected readonly bulkNote = signal('');
  protected readonly notes: Record<string, string> = {};

  protected readonly selectedProject = computed(
    () => this.projects().find((p) => p.id === this.selectedProjectId()) ?? null,
  );

  protected readonly projectSummaries = computed(() => {
    const allItems = this.items();
    return this.projects()
      .map((project) => {
        const projItems = allItems.filter((i) => i.data_item.project_id === project.id);
        const annotators = new Set(projItems.map((i) => this.resolveAnnotator(i).id));
        return {
          project,
          pendingCount: projItems.length,
          annotatorCount: annotators.size,
        };
      })
      .sort((a, b) => b.pendingCount - a.pendingCount || a.project.name.localeCompare(b.project.name));
  });

  protected readonly annotatorGroups = computed<AnnotatorGroup[]>(() => {
    const pid = this.selectedProjectId();
    if (!pid) return [];
    const map = new Map<string, AnnotatorGroup & { batchKeys: Set<string> }>();
    for (const item of this.items()) {
      if (item.data_item.project_id !== pid) continue;
      const actor = this.resolveAnnotator(item);
      const batchKey = item.data_item.assignment_batch_id || '__unbatched__';
      const existing = map.get(actor.id);
      if (existing) {
        existing.count++;
        existing.labelCount += item.annotations.length;
        existing.batchKeys.add(batchKey);
        existing.batchCount = existing.batchKeys.size;
        if (item.data_item.updated_at > existing.latestAt) existing.latestAt = item.data_item.updated_at;
      } else {
        map.set(actor.id, {
          annotatorId: actor.id,
          name: actor.name,
          count: 1,
          labelCount: item.annotations.length,
          batchKeys: new Set([batchKey]),
          batchCount: 1,
          latestAt: item.data_item.updated_at,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  });

  protected readonly selectedAnnotator = computed(
    () => this.annotatorGroups().find((g) => g.annotatorId === this.selectedAnnotatorId()) ?? null,
  );

  protected readonly annotatorBatches = computed<ReviewBatchGroup[]>(() => {
    const pid = this.selectedProjectId();
    const aid = this.selectedAnnotatorId();
    if (!pid || !aid) return [];
    const map = new Map<string, ReviewBatchGroup>();
    for (const item of this.items()) {
      if (item.data_item.project_id !== pid || this.resolveAnnotator(item).id !== aid) continue;
      const batchId = item.data_item.assignment_batch_id || '__unbatched__';
      const batchNum = item.data_item.assignment_batch_number || (batchId === '__unbatched__' ? 999999 : 0);
      const title =
        item.data_item.assignment_batch_title ||
        (batchId === '__unbatched__' ? 'Direct / Unbatched Submissions' : 'Assigned Batch');
      const assignedAt = item.data_item.assignment_batch_created_at || item.data_item.assigned_at || '';
      const existing = map.get(batchId);
      if (existing) {
        existing.count++;
        existing.labelCount += item.annotations.length;
        if (!existing.assignedAt && assignedAt) existing.assignedAt = assignedAt;
        if (item.data_item.updated_at > existing.latestAt) existing.latestAt = item.data_item.updated_at;
      } else {
        map.set(batchId, {
          batchId,
          batchNumber: batchNum,
          title,
          assignedAt,
          latestAt: item.data_item.updated_at,
          count: 1,
          labelCount: item.annotations.length,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => a.batchNumber - b.batchNumber || a.title.localeCompare(b.title),
    );
  });

  protected readonly selectedBatchGroup = computed(
    () => this.annotatorBatches().find((b) => b.batchId === this.selectedBatchId()) ?? null,
  );

  protected readonly scopedItems = computed(() => {
    const pid = this.selectedProjectId();
    const aid = this.selectedAnnotatorId();
    const bid = this.selectedBatchId();
    if (!pid || !aid || !bid) return [];
    return this.items().filter((i) => {
      if (i.data_item.project_id !== pid || this.resolveAnnotator(i).id !== aid) return false;
      const itemBatch = i.data_item.assignment_batch_id || '__unbatched__';
      return itemBatch === bid;
    });
  });

  protected readonly selectedCount = computed(() => {
    const selected = this.selectedIds();
    return this.scopedItems().filter((i) => selected.has(i.data_item.id)).length;
  });

  protected readonly allScopedSelected = computed(() => {
    const list = this.scopedItems();
    const selected = this.selectedIds();
    return list.length > 0 && list.every((i) => selected.has(i.data_item.id));
  });

  protected readonly someScopedSelected = computed(() => {
    const selected = this.selectedIds();
    return this.scopedItems().some((i) => selected.has(i.data_item.id));
  });

  ngOnInit(): void {
    const pid = this.route.snapshot.queryParamMap.get('projectId');
    const aid = this.route.snapshot.queryParamMap.get('annotatorId');
    const bid = this.route.snapshot.queryParamMap.get('batchId');
    if (pid) {
      this.selectedProjectId.set(pid);
    }
    if (aid) {
      this.selectedAnnotatorId.set(aid);
    }
    if (bid) {
      this.selectedBatchId.set(bid);
    }
    this.loadPending();
  }

  protected loadPending(): void {
    this.loading.set(true);
    this.loadError.set('');
    forkJoin({
      projects: this.projectsService.listProjects(),
      items: this.annotationsService.listPendingReviews(),
    }).subscribe({
      next: ({ projects, items }) => {
        this.projects.set(projects);
        this.items.set(items);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.error?.message || 'The annotation review queue could not be loaded.');
      },
    });
  }

  protected selectProject(projectId: string): void {
    this.selectedProjectId.set(projectId);
    this.selectedAnnotatorId.set(null);
    this.selectedBatchId.set(null);
    this.selectedIds.set(new Set());
  }

  protected selectAnnotator(annotatorId: string | null): void {
    this.selectedAnnotatorId.set(annotatorId);
    this.selectedBatchId.set(null);
    this.selectedIds.set(new Set());
  }

  protected selectBatch(batchId: string): void {
    this.selectedBatchId.set(batchId);
    this.selectedIds.set(new Set());
  }

  protected clearSelection(): void {
    this.selectedBatchId.set(null);
    this.selectedAnnotatorId.set(null);
    this.selectedProjectId.set(null);
    this.selectedIds.set(new Set());
  }

  protected goBack(): void {
    this.selectedIds.set(new Set());
    if (this.selectedBatchId()) {
      this.selectedBatchId.set(null);
    } else if (this.selectedAnnotatorId()) {
      this.selectedAnnotatorId.set(null);
    } else {
      this.selectedProjectId.set(null);
    }
  }

  private resolveAnnotator(item: PendingAnnotationReviewItem): { id: string; name: string } {
    const id = item.data_item.annotated_by_id || item.annotations[0]?.annotator_id || item.data_item.uploaded_by_id;
    const name = item.data_item.annotated_by_name || item.annotations[0]?.annotator_name || item.data_item.uploaded_by_name || 'Annotator';
    return { id, name };
  }

  protected initials(name: string): string {
    const parts = (name || 'A').trim().split(/\s+/);
    return parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : parts[0].slice(0, 2).toUpperCase();
  }

  protected onTimelineChanged(itemId: string): void {
    if (this.inspectedItem()?.data_item.id === itemId) {
      this.inspectedItem.set(null);
    }
    this.loadPending();
  }

  protected setNote(itemId: string, value: string): void {
    this.notes[itemId] = value;
  }

  protected isPending(itemId: string): 'approve' | 'request_changes' | 'reject' | null {
    return this.pendingAction()[itemId] ?? null;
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
    const list = this.scopedItems();
    if (this.allScopedSelected()) {
      this.selectedIds.set(new Set());
    } else {
      this.selectedIds.set(new Set(list.map((i) => i.data_item.id)));
    }
  }

  protected clearSelectedIds(): void {
    this.selectedIds.set(new Set());
  }

  protected bulkReview(action: 'approve' | 'request_changes' | 'reject'): void {
    if (this.bulkPending()) return;
    const selected = this.selectedIds();
    const targetIds = this.scopedItems()
      .filter((i) => selected.has(i.data_item.id))
      .map((i) => i.data_item.id);
    if (targetIds.length === 0) return;

    this.bulkPending.set(action);
    this.annotationsService.bulkReviewAnnotations(targetIds, action, this.bulkNote()).subscribe({
      next: (res) => {
        const processedSet = new Set(targetIds);
        this.items.update((prev) => prev.filter((i) => !processedSet.has(i.data_item.id)));
        this.selectedIds.set(new Set());
        this.bulkNote.set('');
        if (this.inspectedItem() && processedSet.has(this.inspectedItem()!.data_item.id)) {
          this.inspectedItem.set(null);
        }
        this.feedbackTone.set('success');
        if (action === 'approve') {
          this.feedback.set(`Approved ${res.processed_count} annotated item(s) into Datasets.`);
          this.toast.success(`${res.processed_count} annotation(s) approved into Datasets.`);
        } else if (action === 'request_changes') {
          this.feedback.set(`Sent ${res.processed_count} item(s) back to the annotator for rework.`);
          this.toast.success(`Rework requested for ${res.processed_count} item(s).`);
        } else {
          this.feedback.set(`Rejected ${res.processed_count} item(s) without rework (locked unless reopened by an admin).`);
          this.toast.success(`Rejected ${res.processed_count} item(s) (no rework).`);
        }
        this.bulkPending.set(null);
      },
      error: (err) => {
        this.feedbackTone.set('error');
        this.feedback.set(err?.error?.message || 'Bulk review action failed.');
        this.toast.error('Bulk review failed.');
        this.bulkPending.set(null);
      },
    });
  }

  protected review(itemId: string, action: 'approve' | 'request_changes' | 'reject'): void {
    if (this.isPending(itemId)) return;
    const note = this.notes[itemId] || '';
    this.pendingAction.update((state) => ({ ...state, [itemId]: action }));
    this.annotationsService.reviewAnnotations(itemId, action, note).subscribe({
      next: (updated) => {
        this.items.update((prev) => prev.filter((i) => i.data_item.id !== itemId));
        this.selectedIds.update((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
        if (this.inspectedItem()?.data_item.id === itemId) {
          this.inspectedItem.set(null);
        }
        this.feedbackTone.set('success');
        if (action === 'approve') {
          this.feedback.set(`"${updated.file_name}" approved and added to Datasets.`);
          this.toast.success('Annotation approved into dataset.');
        } else if (action === 'request_changes') {
          this.feedback.set(`"${updated.file_name}" sent back to annotator for rework.`);
          this.toast.success('Rework requested.');
        } else {
          this.feedback.set(`"${updated.file_name}" rejected without rework (locked unless reopened by an admin).`);
          this.toast.success('Item rejected (no rework).');
        }
        this.pendingAction.update((state) => ({ ...state, [itemId]: null }));
      },
      error: (err) => {
        this.feedbackTone.set('error');
        this.feedback.set(err?.error?.message || 'The review action could not be completed.');
        this.toast.error('Review action failed.');
        this.pendingAction.update((state) => ({ ...state, [itemId]: null }));
      },
    });
  }

  protected toSvgPoints(points: Point2D[]): string {
    return points.map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`).join(' ');
  }

  protected formatMode(mode: string): string {
    return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected formatGeometry(ann: AnnotationRecord): string {
    if (ann.geometry.bbox) {
      const b = ann.geometry.bbox;
      return `x:${b.x.toFixed(3)} y:${b.y.toFixed(3)} w:${b.width.toFixed(3)} h:${b.height.toFixed(3)}`;
    }
    if (ann.geometry.polygon) {
      return `${ann.geometry.polygon.length} polygon vertices`;
    }
    if (ann.geometry.keypoints) {
      return `${ann.geometry.keypoints.length} keypoints`;
    }
    return 'image classification';
  }
}

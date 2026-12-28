import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin } from 'rxjs';
import { ApiClientService } from '../../core/services/api-client.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ItemTimelineModalComponent } from '../../shared/components/item-timeline-modal/item-timeline-modal.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { DataItem, Project, ProjectAssignmentOverview } from '../../shared/models/platform.model';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { ProjectsService } from '../projects/projects.service';
import { ContributionsService } from './contributions.service';

interface UploaderGroup {
  userId: string;
  name: string;
  email?: string;
  count: number;
  flaggedCount: number;
  latestAt: string;
}

@Component({
  selector: 'dn-data-review',
  standalone: true,
  imports: [
    FormsModule,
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
        eyebrow="Admin Gate"
        title="Data Review"
        subtitle="Select a project and contributor to inspect and approve uploaded images before they enter the annotation queue."
      >
        @if (selectedProjectId()) {
          <button type="button" (click)="goBack()" class="dn-btn dn-btn-secondary">
            <mat-icon class="!text-[16px] !h-4 !w-4">arrow_back</mat-icon>
            {{ selectedContributorId() ? 'Back to contributors' : 'All projects' }}
          </button>
        }
        <button type="button" (click)="loadPending()" [disabled]="loading()" class="dn-btn dn-btn-secondary">
          <mat-icon class="!text-[16px] !h-4 !w-4">refresh</mat-icon>
          Refresh queue
        </button>
      </dn-page-header>

      @if (selectedProject(); as proj) {
        <nav class="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[var(--dn-text-muted)]" aria-label="Review breadcrumb">
          <button type="button" (click)="clearSelection()" class="font-medium hover:text-[var(--dn-accent)]">
            Projects
          </button>
          <mat-icon class="!text-[14px] !h-3.5 !w-3.5">chevron_right</mat-icon>
          <button
            type="button"
            (click)="selectedContributorId.set(null)"
            class="font-medium hover:text-[var(--dn-accent)]"
            [class.text-[var(--dn-text)]]="!selectedContributorId()"
          >
            {{ proj.name }}
          </button>
          @if (selectedContributor(); as contrib) {
            <mat-icon class="!text-[14px] !h-3.5 !w-3.5">chevron_right</mat-icon>
            <span class="font-semibold text-[var(--dn-text)]">{{ contrib.name }}</span>
          }
        </nav>

        @if (assignmentOverview(); as overview) {
          @if (overview.unassigned_ready_count > 0 || overview.batches.length > 0) {
            <div class="mb-5 dn-card border-indigo-500/25 bg-indigo-500/5 px-4 py-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div class="space-y-0.5">
                <p class="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                  Approved Ready Pool · {{ overview.unassigned_ready_count }} Unassigned Image(s)
                </p>
                <p class="text-xs text-[var(--dn-text-muted)]">
                  @if (overview.unassigned_ready_count > 0) {
                    Choose whether to annotate approved images yourself or assign them in batches to project collaborators.
                  } @else {
                    All approved images in this project are currently assigned across {{ overview.batches.length }} batch(es).
                  }
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2 shrink-0">
                @if (overview.unassigned_ready_count > 0) {
                  <button
                    type="button"
                    (click)="annotateMyself(overview)"
                    class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                  >
                    <mat-icon class="!text-[15px] !h-4 !w-4">draw</mat-icon>
                    Annotate myself
                  </button>
                  <button
                    type="button"
                    (click)="openAssignModal()"
                    class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
                  >
                    <mat-icon class="!text-[15px] !h-4 !w-4">assignment_ind</mat-icon>
                    Assign to collaborators
                  </button>
                }
                <button
                  type="button"
                  (click)="goToProjectAssignments(proj.id)"
                  class="dn-btn dn-btn-ghost !px-2.5 !py-1.5 !text-xs"
                >
                  Batch status ({{ overview.batches.length }})
                </button>
              </div>
            </div>
          }
        }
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
          title="Could not load data review queue"
          [description]="loadError()"
          actionLabel="Retry"
          (actionClick)="loadPending()"
        />
      } @else if (!selectedProjectId()) {
        @if (projectSummaries().length === 0) {
          <dn-empty-state
            icon="workspaces"
            title="No projects available"
            description="Create a project first before reviewing uploaded image contributions."
          />
        } @else {
          <div class="dn-card overflow-hidden">
            <div class="dn-table-wrap !border-0 !rounded-none">
              <table class="dn-table min-w-[660px]">
                <thead>
                  <tr>
                    <th class="dn-th">Project</th>
                    <th class="dn-th">Mode</th>
                    <th class="dn-th">Uploaders</th>
                    <th class="dn-th">Pending Queue</th>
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
                        {{ entry.contributorCount }} {{ entry.contributorCount === 1 ? 'uploader' : 'uploaders' }} waiting
                      </td>
                      <td class="dn-td">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <dn-status-badge
                            [label]="entry.pendingCount + ' pending'"
                            [tone]="entry.pendingCount > 0 ? 'warning' : 'neutral'"
                          />
                          @if (entry.flaggedCount > 0) {
                            <span class="dn-chip !bg-rose-500/10 !text-rose-700 dark:!text-rose-300 !border-rose-500/20 !text-[10px]">
                              {{ entry.flaggedCount }} flagged
                            </span>
                          }
                        </div>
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
      } @else if (!selectedContributorId()) {
        @if (uploaderGroups().length === 0) {
          <dn-empty-state
            icon="verified"
            title="No pending uploads in this project"
            description="All uploaded images in this project have already been reviewed."
            actionLabel="Back to all projects"
            (actionClick)="clearSelection()"
          />
        } @else {
          <div class="dn-card overflow-hidden">
            <div class="dn-card-header">
              <div>
                <h2 class="dn-card-title">Contributors with pending uploads</h2>
                <p class="dn-card-subtitle">Select an uploader to inspect and approve their submitted images.</p>
              </div>
              <span class="dn-chip">{{ uploaderGroups().length }} uploader(s)</span>
            </div>
            <div class="divide-y divide-[var(--dn-border)]">
              @for (group of uploaderGroups(); track group.userId) {
                <button
                  type="button"
                  (click)="selectedContributorId.set(group.userId)"
                  class="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 text-left transition-colors hover:bg-[var(--dn-surface-subtle)]"
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-xs font-bold text-indigo-600 dark:text-indigo-300">
                      {{ initials(group.name) }}
                    </span>
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold">{{ group.name }}</p>
                      <p class="dn-caption truncate">
                        {{ group.email || 'Project contributor' }} · Latest {{ group.latestAt | relativeTime }}
                      </p>
                    </div>
                  </div>
                  <div class="flex items-center gap-3 shrink-0">
                    @if (group.flaggedCount > 0) {
                      <span class="dn-chip !bg-rose-500/10 !text-rose-700 dark:!text-rose-300 !border-rose-500/20 !text-[11px]">
                        {{ group.flaggedCount }} flagged
                      </span>
                    }
                    <dn-status-badge [label]="group.count + ' image(s)'" tone="warning" />
                    <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-[var(--dn-text-muted)]">chevron_right</mat-icon>
                  </div>
                </button>
              }
            </div>
          </div>
        }
      } @else if (scopedItems().length === 0) {
        <dn-empty-state
          icon="verified"
          title="All submissions reviewed"
          description="There are no remaining pending uploads from this contributor in the selected project."
          actionLabel="Back to contributors"
          (actionClick)="selectedContributorId.set(null)"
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
              @if (scopedCleanCount() > 0 && scopedCleanCount() < scopedItems().length) {
                <button
                  type="button"
                  (click)="selectCleanOnly()"
                  [disabled]="bulkPending() !== null"
                  class="dn-btn dn-btn-ghost !px-2 !py-1 !text-xs text-emerald-700 dark:text-emerald-300"
                >
                  Select clean ({{ scopedCleanCount() }})
                </button>
              }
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
                placeholder="Bulk review note..."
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
                  Approve selected ({{ selectedCount() }})
                }
              </button>
              <button
                type="button"
                (click)="bulkReview('reject')"
                [disabled]="selectedCount() === 0 || bulkPending() !== null"
                class="dn-btn dn-btn-danger !px-3 !py-1.5 !text-xs"
              >
                @if (bulkPending() === 'reject') {
                  Rejecting {{ selectedCount() }}...
                } @else {
                  Reject selected ({{ selectedCount() }})
                }
              </button>
            </div>
          </div>

          <div class="space-y-2.5">
          @for (item of scopedItems(); track item.id) {
            <article
              class="dn-card dn-card-interactive px-3.5 py-3 sm:px-4 transition-shadow"
              [class.ring-2]="isSelected(item.id)"
              [class.ring-indigo-500/40]="isSelected(item.id)"
            >
              <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div class="flex min-w-0 flex-1 items-start sm:items-center gap-3">
                  <input
                    type="checkbox"
                    [checked]="isSelected(item.id)"
                    (change)="toggleSelected(item.id)"
                    [disabled]="bulkPending() !== null || isPending(item.id) !== null"
                    [aria-label]="'Select ' + item.file_name"
                    class="mt-1 sm:mt-0 h-4 w-4 shrink-0 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    (click)="inspectedItem.set(item)"
                    class="group relative h-14 w-20 sm:h-16 sm:w-24 shrink-0 overflow-hidden rounded-lg border border-[var(--dn-border)] bg-slate-950 focus:outline-none"
                    title="Click to inspect full-size image"
                  >
                    <img
                      [src]="api.resolveAssetUrl(item.file_url)"
                      [alt]="item.file_name"
                      class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      loading="lazy"
                    />
                    <span class="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/0 opacity-0 transition-all group-hover:bg-slate-950/45 group-hover:opacity-100">
                      <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-white">zoom_in</mat-icon>
                    </span>
                  </button>

                  <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        {{ item.project_name || 'Project' }}
                      </span>
                      <span class="text-slate-300 dark:text-slate-600">·</span>
                      <h3 class="truncate text-sm font-semibold text-[var(--dn-text)]" [title]="item.file_name">
                        {{ item.file_name }}
                      </h3>
                      <dn-status-badge label="Pending Data QA" tone="warning" />
                    </div>

                    <div class="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>By {{ item.uploaded_by_name }}</span>
                      <span>·</span>
                      <span>{{ item.created_at | relativeTime }}</span>
                      <span>·</span>
                      <span class="font-mono text-[11px]">{{ item.width }}×{{ item.height }}</span>
                    </div>

                    @if (item.quality_report?.has_warnings) {
                      <div class="flex flex-wrap items-center gap-1.5 pt-1">
                        @if (item.quality_report?.overridden_by_uploader) {
                          <span class="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                            <mat-icon class="!text-[12px] !h-3 !w-3">gavel</mat-icon>
                            Uploaded despite warning
                          </span>
                        }
                        @for (flag of item.quality_report?.flags ?? []; track flag.code) {
                          <span
                            class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            [class.bg-rose-500/15]="flag.severity === 'error'"
                            [class.text-rose-700]="flag.severity === 'error'"
                            [class.dark:text-rose-300]="flag.severity === 'error'"
                            [class.bg-amber-500/15]="flag.severity !== 'error'"
                            [class.text-amber-800]="flag.severity !== 'error'"
                            [class.dark:text-amber-300]="flag.severity !== 'error'"
                          >
                            {{ flag.message }}
                          </span>
                        }
                      </div>
                    }
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 lg:shrink-0">
                  <input
                    type="text"
                    [ngModel]="notes[item.id] || ''"
                    (ngModelChange)="setNote(item.id, $event)"
                    [disabled]="isPending(item.id) !== null"
                    placeholder="Review note..."
                    class="dn-input !w-full sm:!w-44 !py-1.5 !text-xs"
                  />
                  <button
                    type="button"
                    (click)="timelineItemId.set(item.id)"
                    class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                    title="View lifecycle timeline up to current stage"
                    aria-label="View lifecycle timeline"
                  >
                    <mat-icon class="!text-[15px] !h-4 !w-4">history</mat-icon>
                    Timeline
                  </button>
                  <button
                    type="button"
                    (click)="inspectedItem.set(item)"
                    class="dn-btn !px-2.5 !py-1.5 !text-xs"
                    [class.dn-btn-primary]="(item.quality_report?.matched_items?.length ?? 0) > 0"
                    [class.!bg-amber-600]="(item.quality_report?.matched_items?.length ?? 0) > 0"
                    [class.!border-amber-600]="(item.quality_report?.matched_items?.length ?? 0) > 0"
                    [class.dn-btn-secondary]="(item.quality_report?.matched_items?.length ?? 0) === 0"
                    title="Inspect full size & Gatekeeper evidence"
                  >
                    <mat-icon class="!text-[15px] !h-4 !w-4">
                      {{ (item.quality_report?.matched_items?.length ?? 0) > 0 ? 'compare' : 'visibility' }}
                    </mat-icon>
                    {{ (item.quality_report?.matched_items?.length ?? 0) > 0 ? 'Compare (' + item.quality_report!.matched_items.length + ')' : 'View' }}
                  </button>
                  <button
                    type="button"
                    (click)="review(item.id, 'approve')"
                    [disabled]="isPending(item.id) !== null"
                    class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
                  >
                    @if (isPending(item.id) === 'approve') { Approving... } @else { Approve }
                  </button>
                  <button
                    type="button"
                    (click)="review(item.id, 'reject')"
                    [disabled]="isPending(item.id) !== null"
                    class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs text-rose-600 dark:text-rose-400"
                    title="Reject without rework (locked unless reopened by an admin)"
                  >
                    @if (isPending(item.id) === 'reject') { Rejecting... } @else { Reject }
                  </button>
                  <button
                    type="button"
                    (click)="deleteItem(item)"
                    [disabled]="isPending(item.id) !== null"
                    class="dn-btn dn-btn-danger !px-2 !py-1.5 !text-xs"
                    title="Delete item"
                    aria-label="Delete item"
                  >
                    <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                  </button>
                </div>
              </div>
            </article>
          }
          </div>
        </div>
      }

      <dn-modal
        [open]="inspectedItem() !== null"
        size="xl"
        [title]="inspectedItem()?.file_name || 'Data Item Inspection'"
        [subtitle]="
          inspectedItem()
            ? (inspectedItem()!.project_name || 'Project') +
              ' · ' +
              inspectedItem()!.width +
              '×' +
              inspectedItem()!.height +
              ' · Uploaded by ' +
              inspectedItem()!.uploaded_by_name
            : ''
        "
        (closed)="inspectedItem.set(null)"
      >
        @if (inspectedItem(); as item) {
          <div class="space-y-4">
            @if (item.quality_report?.has_warnings) {
              <div class="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2" role="alert">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                    <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">warning_amber</mat-icon>
                    <span>
                      Gatekeeper Diagnostics
                      @if (item.quality_report?.overridden_by_uploader) {
                        · Contributor saw warnings &amp; proceeded with upload
                      }
                    </span>
                  </div>
                  <span class="font-mono text-[11px] text-amber-800 dark:text-amber-300">
                    Sharpness {{ item.quality_report?.blur_score ?? 0 }} · Luma {{ item.quality_report?.brightness ?? 0 }}/255
                  </span>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  @for (flag of item.quality_report?.flags ?? []; track flag.code) {
                    <span
                      class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      [class.bg-rose-500/15]="flag.severity === 'error'"
                      [class.text-rose-700]="flag.severity === 'error'"
                      [class.dark:text-rose-300]="flag.severity === 'error'"
                      [class.bg-amber-500/20]="flag.severity !== 'error'"
                      [class.text-amber-900]="flag.severity !== 'error'"
                      [class.dark:text-amber-200]="flag.severity !== 'error'"
                    >
                      {{ flag.message }}
                    </span>
                  }
                </div>
              </div>
            }

            @if ((item.quality_report?.matched_items?.length ?? 0) > 0) {
              <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="dn-eyebrow">Submitted for Review</span>
                    <span class="font-mono text-[11px] text-[var(--dn-text-muted)]">{{ item.width }}×{{ item.height }}</span>
                  </div>
                  <div class="relative rounded-lg bg-slate-950 p-2 flex items-center justify-center border border-[var(--dn-border)]">
                    <img
                      [src]="api.resolveAssetUrl(item.file_url)"
                      [alt]="item.file_name"
                      class="max-h-[48vh] w-auto max-w-full rounded object-contain"
                    />
                  </div>
                  <p class="text-xs font-medium truncate">{{ item.file_name }}</p>
                  <p class="text-[11px] text-[var(--dn-text-muted)]">By {{ item.uploaded_by_name }} · {{ item.created_at | relativeTime }}</p>
                </div>

                <div class="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <span class="dn-eyebrow text-rose-600 dark:text-rose-300">Matched Evidence in Project</span>
                    <span class="dn-chip !text-[10px]">{{ item.quality_report!.matched_items.length }} match(es)</span>
                  </div>

                  <div class="space-y-3 max-h-[54vh] overflow-y-auto pr-1">
                    @for (match of item.quality_report!.matched_items; track match.id) {
                      <div class="rounded-lg border border-[var(--dn-border)] bg-[var(--dn-surface)] p-2.5 space-y-2">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <span
                            class="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
                            [class.bg-rose-500/15]="match.match_type === 'exact'"
                            [class.text-rose-700]="match.match_type === 'exact'"
                            [class.dark:text-rose-300]="match.match_type === 'exact'"
                            [class.bg-amber-500/15]="match.match_type !== 'exact'"
                            [class.text-amber-800]="match.match_type !== 'exact'"
                            [class.dark:text-amber-300]="match.match_type !== 'exact'"
                          >
                            {{ match.match_type === 'exact' ? '100% Exact Duplicate' : match.similarity_percent + '% Perceptual Match' }}
                          </span>
                          <span class="dn-code !text-[10px]">{{ formatStatus(match.status) }}</span>
                        </div>
                        <div class="rounded-lg bg-slate-950 p-1.5 flex items-center justify-center border border-[var(--dn-border)]">
                          <img
                            [src]="api.resolveAssetUrl(match.file_url)"
                            [alt]="match.file_name"
                            class="max-h-[34vh] w-auto max-w-full rounded object-contain"
                          />
                        </div>
                        <div class="text-[11px] text-[var(--dn-text-muted)]">
                          <p class="font-semibold text-[var(--dn-text)] truncate">{{ match.file_name }}</p>
                          <p>Uploaded by {{ match.uploaded_by_name || 'Project contributor' }}</p>
                        </div>
                      </div>
                    }
                  </div>
                </div>
              </div>
            } @else {
              <div class="relative rounded-xl bg-slate-950 p-2 flex items-center justify-center border border-[var(--dn-border)]">
                <img
                  [src]="api.resolveAssetUrl(item.file_url)"
                  [alt]="item.file_name"
                  class="max-h-[65vh] w-auto max-w-full rounded-lg object-contain"
                />
                <button
                  type="button"
                  (click)="timelineItemId.set(item.id)"
                  class="absolute top-3 right-3 z-10 inline-flex items-center gap-1 rounded-full bg-slate-900/85 hover:bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white border border-white/15 shadow-sm transition-colors"
                  title="View timeline up to current stage"
                >
                  <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
                  Timeline
                </button>
              </div>
            }

            <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <label class="block flex-1">
                <span class="dn-label">Review note</span>
                <input
                  type="text"
                  [ngModel]="notes[item.id] || ''"
                  (ngModelChange)="setNote(item.id, $event)"
                  [disabled]="isPending(item.id) !== null"
                  placeholder="Optional note for the uploader..."
                  class="dn-input"
                />
              </label>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  (click)="timelineItemId.set(item.id)"
                  class="dn-btn dn-btn-secondary"
                >
                  <mat-icon class="!text-[16px] !h-4 !w-4">history</mat-icon>
                  Timeline
                </button>
                <button
                  type="button"
                  (click)="review(item.id, 'approve')"
                  [disabled]="isPending(item.id) !== null"
                  class="dn-btn dn-btn-primary !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
                >
                  @if (isPending(item.id) === 'approve') { Approving... } @else { Approve to unannotated }
                </button>
                <button
                  type="button"
                  (click)="review(item.id, 'reject')"
                  [disabled]="isPending(item.id) !== null"
                  class="dn-btn dn-btn-secondary text-rose-600 dark:text-rose-400"
                  title="Reject without rework (locked unless reopened by an admin)"
                >
                  @if (isPending(item.id) === 'reject') { Rejecting... } @else { Reject (No Rework) }
                </button>
                <button
                  type="button"
                  (click)="deleteItem(item)"
                  [disabled]="isPending(item.id) !== null"
                  class="dn-btn dn-btn-danger"
                >
                  <mat-icon class="!text-[16px] !h-4 !w-4">delete_outline</mat-icon>
                  Delete
                </button>
              </div>
            </div>
          </div>
        }
      </dn-modal>

      <dn-modal
        [open]="assignModalOpen()"
        title="Assign Approved Images to Collaborator"
        subtitle="Select a collaborator and choose how many unassigned approved images to send as a batch."
        (closed)="closeAssignModal()"
      >
        @if (assignmentOverview(); as overview) {
          <form (ngSubmit)="submitBatchAssignment()" class="space-y-4">
            <div class="flex items-center justify-between rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-3.5 py-2.5 text-xs">
              <span class="text-[var(--dn-text-muted)]">Unassigned approved images</span>
              <span class="font-mono text-sm font-bold text-indigo-600 dark:text-indigo-300">
                {{ overview.unassigned_ready_count }} available
              </span>
            </div>

            @if (assignError()) {
              <div class="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300" role="alert">
                {{ assignError() }}
              </div>
            }

            @if (overview.collaborators.length === 0) {
              <div class="rounded-xl border border-dashed border-[var(--dn-border)] p-4 text-center text-xs text-[var(--dn-text-muted)]">
                No approved collaborators in this project yet. Grant collaborator access in Project Access first, or annotate the images yourself.
              </div>
            } @else {
              <div>
                <label class="dn-label" for="dr-assignee-select">Project Collaborator</label>
                <select
                  id="dr-assignee-select"
                  name="drAssigneeId"
                  [(ngModel)]="assignTargetUserId"
                  required
                  class="dn-select"
                >
                  <option value="">Select collaborator...</option>
                  @for (collab of overview.collaborators; track collab.user_id) {
                    <option [value]="collab.user_id">
                      {{ collab.full_name }} ({{ collab.email }}) · {{ collab.active_images }} active / {{ collab.pending_batches }} pending
                    </option>
                  }
                </select>
              </div>

              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="dn-label !mb-0" for="dr-assign-count">Images to assign</label>
                  <div class="flex flex-wrap gap-1.5">
                    @if (overview.unassigned_ready_count >= 10) {
                      <button type="button" (click)="assignCount = 10" class="dn-code hover:border-[var(--dn-accent)]">10</button>
                    }
                    @if (overview.unassigned_ready_count >= 25) {
                      <button type="button" (click)="assignCount = 25" class="dn-code hover:border-[var(--dn-accent)]">25</button>
                    }
                    @if (overview.unassigned_ready_count >= 2) {
                      <button type="button" (click)="assignCount = halfCount(overview.unassigned_ready_count)" class="dn-code hover:border-[var(--dn-accent)]">
                        Half ({{ halfCount(overview.unassigned_ready_count) }})
                      </button>
                    }
                    <button type="button" (click)="assignCount = overview.unassigned_ready_count" class="dn-code hover:border-[var(--dn-accent)]">
                      All ({{ overview.unassigned_ready_count }})
                    </button>
                  </div>
                </div>
                <input
                  id="dr-assign-count"
                  type="number"
                  name="drAssignCount"
                  [(ngModel)]="assignCount"
                  [min]="1"
                  [max]="overview.unassigned_ready_count"
                  required
                  class="dn-input font-mono"
                />
                <p class="dn-help-text mt-1">
                  {{ Math.max(0, overview.unassigned_ready_count - (assignCount || 0)) }} image(s) will remain unassigned for other collaborators or yourself.
                </p>
              </div>

              <label class="block">
                <span class="dn-label">Batch instructions <span class="font-normal text-[var(--dn-text-subtle)]">(optional)</span></span>
                <textarea
                  name="drAssignNotes"
                  [(ngModel)]="assignNotes"
                  rows="2"
                  placeholder="Optional priority or annotation note for this batch..."
                  class="dn-textarea"
                ></textarea>
              </label>
            }

            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" (click)="closeAssignModal()" [disabled]="assigning()" class="dn-btn dn-btn-secondary">
                Close
              </button>
              @if (overview.collaborators.length > 0 && overview.unassigned_ready_count > 0) {
                <button
                  type="submit"
                  [disabled]="assigning() || !assignTargetUserId || !assignCount || assignCount < 1 || assignCount > overview.unassigned_ready_count"
                  class="dn-btn dn-btn-primary"
                >
                  <mat-icon class="!text-[16px] !h-4 !w-4">send</mat-icon>
                  {{ assigning() ? 'Assigning...' : 'Send batch to collaborator' }}
                </button>
              }
            </div>
          </form>
        }
      </dn-modal>

      <dn-item-timeline-modal
        [itemId]="timelineItemId()"
        (closed)="timelineItemId.set(null)"
        (itemUpdated)="loadPending()"
        (itemDeleted)="loadPending()"
      />
    </div>
  `,
})
export class ContributionsComponent implements OnInit {
  private readonly contributionsService = inject(ContributionsService);
  private readonly projectsService = inject(ProjectsService);
  private readonly router = inject(Router);
  protected readonly api = inject(ApiClientService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);
  protected readonly Math = Math;

  protected readonly loading = signal(true);
  protected readonly projects = signal<Project[]>([]);
  protected readonly items = signal<DataItem[]>([]);
  protected readonly selectedProjectId = signal<string | null>(null);
  protected readonly selectedContributorId = signal<string | null>(null);
  protected readonly assignmentOverview = signal<ProjectAssignmentOverview | null>(null);
  protected readonly assignModalOpen = signal(false);
  protected readonly assigning = signal(false);
  protected readonly assignError = signal('');
  protected assignTargetUserId = '';
  protected assignCount = 1;
  protected assignNotes = '';
  protected readonly inspectedItem = signal<DataItem | null>(null);
  protected readonly timelineItemId = signal<string | null>(null);
  protected readonly feedback = signal('');
  protected readonly feedbackTone = signal<'success' | 'error'>('success');
  protected readonly loadError = signal('');
  protected readonly pendingAction = signal<Record<string, 'approve' | 'reject' | 'delete' | null>>({});
  protected readonly selectedIds = signal<Set<string>>(new Set());
  protected readonly bulkPending = signal<'approve' | 'reject' | null>(null);
  protected readonly bulkNote = signal('');
  protected readonly notes: Record<string, string> = {};

  protected readonly selectedProject = computed(
    () => this.projects().find((p) => p.id === this.selectedProjectId()) ?? null,
  );

  protected readonly projectSummaries = computed(() => {
    const allItems = this.items();
    return this.projects()
      .map((project) => {
        const projItems = allItems.filter((i) => i.project_id === project.id);
        const contributors = new Set(projItems.map((i) => i.uploaded_by_id));
        const flaggedCount = projItems.filter((i) => i.quality_report?.has_warnings).length;
        return {
          project,
          pendingCount: projItems.length,
          flaggedCount,
          contributorCount: contributors.size,
        };
      })
      .sort((a, b) => b.pendingCount - a.pendingCount || a.project.name.localeCompare(b.project.name));
  });

  protected readonly uploaderGroups = computed<UploaderGroup[]>(() => {
    const pid = this.selectedProjectId();
    if (!pid) return [];
    const map = new Map<string, UploaderGroup>();
    for (const item of this.items()) {
      if (item.project_id !== pid) continue;
      const isFlagged = Boolean(item.quality_report?.has_warnings);
      const existing = map.get(item.uploaded_by_id);
      if (existing) {
        existing.count++;
        if (isFlagged) existing.flaggedCount++;
        if (item.created_at > existing.latestAt) existing.latestAt = item.created_at;
      } else {
        map.set(item.uploaded_by_id, {
          userId: item.uploaded_by_id,
          name: item.uploaded_by_name || 'Contributor',
          email: item.uploaded_by_email,
          count: 1,
          flaggedCount: isFlagged ? 1 : 0,
          latestAt: item.created_at,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  });

  protected readonly selectedContributor = computed(
    () => this.uploaderGroups().find((g) => g.userId === this.selectedContributorId()) ?? null,
  );

  protected readonly scopedItems = computed(() => {
    const pid = this.selectedProjectId();
    const uid = this.selectedContributorId();
    if (!pid || !uid) return [];
    return this.items().filter((i) => i.project_id === pid && i.uploaded_by_id === uid);
  });

  protected readonly selectedCount = computed(() => {
    const selected = this.selectedIds();
    return this.scopedItems().filter((i) => selected.has(i.id)).length;
  });

  protected readonly allScopedSelected = computed(() => {
    const list = this.scopedItems();
    const selected = this.selectedIds();
    return list.length > 0 && list.every((i) => selected.has(i.id));
  });

  protected readonly someScopedSelected = computed(() => {
    const selected = this.selectedIds();
    return this.scopedItems().some((i) => selected.has(i.id));
  });

  protected readonly scopedCleanCount = computed(
    () => this.scopedItems().filter((i) => !i.quality_report?.has_warnings).length,
  );

  ngOnInit(): void {
    this.loadPending();
  }

  protected loadPending(): void {
    this.loading.set(true);
    this.loadError.set('');
    forkJoin({
      projects: this.projectsService.listProjects(),
      items: this.contributionsService.listPendingDataReview(),
    }).subscribe({
      next: ({ projects, items }) => {
        this.projects.set(projects);
        this.items.set(items);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.error?.message || 'The data review queue could not be loaded.');
      },
    });
  }

  protected selectProject(projectId: string): void {
    this.selectedProjectId.set(projectId);
    this.selectedContributorId.set(null);
    this.selectedIds.set(new Set());
    this.loadAssignments(projectId);
  }

  protected clearSelection(): void {
    this.selectedContributorId.set(null);
    this.selectedProjectId.set(null);
    this.selectedIds.set(new Set());
    this.assignmentOverview.set(null);
  }

  protected goBack(): void {
    this.selectedIds.set(new Set());
    if (this.selectedContributorId()) {
      this.selectedContributorId.set(null);
    } else {
      this.selectedProjectId.set(null);
      this.assignmentOverview.set(null);
    }
  }

  protected loadAssignments(projectId: string): void {
    this.contributionsService.getProjectAssignments(projectId).subscribe({
      next: (overview) => this.assignmentOverview.set(overview),
      error: () => undefined,
    });
  }

  protected openAssignModal(): void {
    const overview = this.assignmentOverview();
    if (!overview) return;
    this.assignError.set('');
    this.assignNotes = '';
    this.assignCount = overview.unassigned_ready_count > 0 ? overview.unassigned_ready_count : 1;
    if (!this.assignTargetUserId && overview.collaborators.length > 0) {
      this.assignTargetUserId = overview.collaborators[0].user_id;
    }
    this.assignModalOpen.set(true);
  }

  protected closeAssignModal(): void {
    if (this.assigning()) return;
    this.assignModalOpen.set(false);
    this.assignError.set('');
  }

  protected submitBatchAssignment(): void {
    const pid = this.selectedProjectId();
    if (!pid || !this.assignTargetUserId || this.assignCount < 1) return;
    this.assigning.set(true);
    this.assignError.set('');
    this.contributionsService
      .assignBatch(pid, {
        assignee_id: this.assignTargetUserId,
        count: Number(this.assignCount),
        notes: this.assignNotes.trim(),
      })
      .subscribe({
        next: (batch) => {
          this.assigning.set(false);
          this.assignNotes = '';
          this.toast.success(`${batch.title} (${batch.item_count} images) assigned to ${batch.assignee_name}.`);
          this.loadAssignments(pid);
          this.assignModalOpen.set(false);
        },
        error: (err) => {
          this.assigning.set(false);
          this.assignError.set(err?.error?.message || 'Could not assign annotation batch.');
        },
      });
  }

  protected annotateMyself(overview: ProjectAssignmentOverview): void {
    if (overview.first_unassigned_id) {
      void this.router.navigate(['/annotations', overview.first_unassigned_id]);
      return;
    }
    void this.router.navigate(['/annotations'], { queryParams: { projectId: overview.project_id } });
  }

  protected goToProjectAssignments(projectId: string): void {
    void this.router.navigate(['/projects', projectId], { queryParams: { section: 'assignments' } });
  }

  protected halfCount(n: number): number {
    return Math.max(1, Math.floor(n / 2));
  }

  protected formatMode(mode: string): string {
    return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected formatStatus(status: string): string {
    return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected initials(name: string): string {
    const parts = (name || 'U').trim().split(/\s+/);
    return parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : parts[0].slice(0, 2).toUpperCase();
  }

  protected setNote(itemId: string, value: string): void {
    this.notes[itemId] = value;
  }

  protected isPending(itemId: string): 'approve' | 'reject' | 'delete' | null {
    return this.pendingAction()[itemId] ?? null;
  }

  protected deleteItem(item: DataItem): void {
    if (this.isPending(item.id)) return;
    this.confirmDialog.confirm(
      {
        title: 'Delete uploaded image?',
        message: `Are you sure you want to permanently delete "${item.file_name}" from the review queue?`,
        confirmLabel: 'Delete image',
      },
      () => {
        this.pendingAction.update((state) => ({ ...state, [item.id]: 'delete' }));
        this.contributionsService.deleteDataItem(item.id).subscribe({
          next: () => {
            this.items.update((prev) => prev.filter((i) => i.id !== item.id));
            if (this.inspectedItem()?.id === item.id) {
              this.inspectedItem.set(null);
            }
            this.feedbackTone.set('success');
            this.feedback.set(`"${item.file_name}" deleted permanently.`);
            this.toast.success('Data item deleted.');
            this.pendingAction.update((state) => ({ ...state, [item.id]: null }));
          },
          error: (err) => {
            this.feedbackTone.set('error');
            this.feedback.set(err?.error?.message || 'Could not delete data item.');
            this.toast.error('Delete failed.');
            this.pendingAction.update((state) => ({ ...state, [item.id]: null }));
          },
        });
      },
    );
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
      this.selectedIds.set(new Set(list.map((i) => i.id)));
    }
  }

  protected selectCleanOnly(): void {
    const clean = this.scopedItems().filter((i) => !i.quality_report?.has_warnings);
    this.selectedIds.set(new Set(clean.map((i) => i.id)));
  }

  protected clearSelectedIds(): void {
    this.selectedIds.set(new Set());
  }

  protected bulkReview(action: 'approve' | 'reject'): void {
    if (this.bulkPending()) return;
    const selected = this.selectedIds();
    const targetIds = this.scopedItems()
      .filter((i) => selected.has(i.id))
      .map((i) => i.id);
    if (targetIds.length === 0) return;

    this.bulkPending.set(action);
    this.contributionsService.bulkReviewDataItems(targetIds, action, this.bulkNote()).subscribe({
      next: (res) => {
        const processedSet = new Set(targetIds);
        this.items.update((prev) => prev.filter((i) => !processedSet.has(i.id)));
        this.selectedIds.set(new Set());
        this.bulkNote.set('');
        if (this.inspectedItem() && processedSet.has(this.inspectedItem()!.id)) {
          this.inspectedItem.set(null);
        }
        this.feedbackTone.set('success');
        this.feedback.set(
          action === 'approve'
            ? `Approved ${res.processed_count} image(s) into the unannotated queue.`
            : `Rejected ${res.processed_count} image(s) (no rework unless reopened by an admin).`,
        );
        this.toast.success(
          action === 'approve'
            ? `${res.processed_count} image(s) approved.`
            : `${res.processed_count} image(s) rejected (locked).`,
        );
        this.bulkPending.set(null);
        if (action === 'approve' && this.selectedProjectId()) {
          this.loadAssignments(this.selectedProjectId()!);
        }
      },
      error: (err) => {
        this.feedbackTone.set('error');
        this.feedback.set(err?.error?.message || 'Bulk review action failed.');
        this.toast.error('Bulk review failed.');
        this.bulkPending.set(null);
      },
    });
  }

  protected review(itemId: string, action: 'approve' | 'reject'): void {
    if (this.isPending(itemId)) return;
    const note = this.notes[itemId] || '';
    this.pendingAction.update((state) => ({ ...state, [itemId]: action }));
    this.contributionsService.reviewDataItem(itemId, action, note).subscribe({
      next: (updated) => {
        this.items.update((prev) => prev.filter((i) => i.id !== itemId));
        this.selectedIds.update((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
        if (this.inspectedItem()?.id === itemId) {
          this.inspectedItem.set(null);
        }
        this.feedbackTone.set('success');
        this.feedback.set(
          action === 'approve'
            ? `"${updated.file_name}" approved and moved to Unannotated Data.`
            : `"${updated.file_name}" rejected without rework (locked unless reopened by an admin).`,
        );
        this.toast.success(action === 'approve' ? 'Data item approved.' : 'Data item rejected (no rework).');
        this.pendingAction.update((state) => ({ ...state, [itemId]: null }));
        if (action === 'approve' && this.selectedProjectId()) {
          this.loadAssignments(this.selectedProjectId()!);
        }
      },
      error: (err) => {
        this.feedbackTone.set('error');
        this.feedback.set(err?.error?.message || 'The review action could not be completed.');
        this.toast.error('Review action failed.');
        this.pendingAction.update((state) => ({ ...state, [itemId]: null }));
      },
    });
  }
}

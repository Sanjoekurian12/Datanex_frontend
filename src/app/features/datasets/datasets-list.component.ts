import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';
import { ApiClientService } from '../../core/services/api-client.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { ContributionsService } from '../contributions/contributions.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ItemTimelineModalComponent } from '../../shared/components/item-timeline-modal/item-timeline-modal.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { DatasetDetail, DatasetSummary, DatasetVersion, Point2D } from '../../shared/models/platform.model';
import { DatePipe } from '@angular/common';
import { DatasetsService } from './datasets.service';

@Component({
  selector: 'dn-datasets-list',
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
    DatePipe,
  ],
  template: `
    <div class="dn-page">
      <dn-page-header
        eyebrow="Verified Releases"
        title="Datasets"
        subtitle="Inspect approved annotation releases and export verified labels in COCO, YOLO, or JSON format."
      >
        <button type="button" (click)="loadDatasets()" class="dn-btn dn-btn-secondary">
          <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">refresh</mat-icon>
          Refresh
        </button>
      </dn-page-header>

      <section class="dn-card p-4 mb-6">
        <div class="dn-toolbar">
          <div class="relative w-full min-w-0 sm:min-w-[220px] sm:flex-1 max-w-md">
            <mat-icon class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 !text-[18px] !h-[18px] !w-[18px] text-slate-400">
              search
            </mat-icon>
            <input
              type="search"
              [ngModel]="searchTerm()"
              (ngModelChange)="searchTerm.set($event)"
              placeholder="Search projects or classes..."
              class="dn-input !pl-9"
              aria-label="Search datasets"
            />
          </div>

          <select
            [ngModel]="modeFilter()"
            (ngModelChange)="modeFilter.set($event)"
            class="dn-select w-full sm:w-56"
            aria-label="Filter by annotation mode"
          >
            <option value="all">All annotation modes</option>
            <option value="object_detection">Object Detection</option>
            <option value="image_segmentation">Image Segmentation</option>
            <option value="image_classification">Image Classification</option>
            <option value="keypoint_detection">Keypoint Detection</option>
          </select>

          <div class="dn-chip">
            <span class="font-semibold text-[var(--dn-text)]">{{ filteredDatasets().length }}</span>
            <span>{{ filteredDatasets().length === 1 ? 'dataset' : 'datasets' }}</span>
          </div>
        </div>
      </section>

      @if (error()) {
        <div class="dn-card dn-card-elevated p-5 mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-start gap-3">
            <div class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-300">
              <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">error_outline</mat-icon>
            </div>
            <div>
              <p class="text-sm font-semibold">Could not load datasets</p>
              <p class="dn-caption mt-1">{{ error() }}</p>
            </div>
          </div>
          <button type="button" (click)="loadDatasets()" class="dn-btn dn-btn-secondary">
            Try again
          </button>
        </div>
      }

      @if (loading()) {
        <dn-loading-skeleton [count]="4" gridClass="grid-cols-1" />
      } @else if (datasets().length === 0 && !error()) {
        <dn-empty-state
          icon="dataset"
          title="No approved datasets yet"
          description="Once annotations are approved in Annotation Review, verified project releases will appear here for inspection and export."
        />
      } @else if (filteredDatasets().length === 0) {
        <dn-empty-state
          icon="search_off"
          title="No matching datasets"
          description="Adjust your search or annotation mode filter to see available releases."
        />
      } @else {
        <div class="dn-card overflow-hidden">
          <div class="dn-table-wrap !border-0 !rounded-none">
            <table class="dn-table min-w-[920px]">
              <thead>
                <tr>
                  <th class="dn-th">Project</th>
                  <th class="dn-th">Classes</th>
                  <th class="dn-th">Approved Data</th>
                  <th class="dn-th">Versions</th>
                  <th class="dn-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (ds of filteredDatasets(); track ds.project_id) {
                  <tr class="dn-tr">
                    <!-- Project & Release Sync Status -->
                    <td class="dn-td max-w-[280px]">
                      <div class="min-w-0">
                        <p class="dn-eyebrow">{{ formatMode(ds.annotation_type) }}</p>
                        <p class="mt-0.5 truncate text-sm font-semibold tracking-tight text-[var(--dn-text)]" [title]="ds.project_name">
                          {{ ds.project_name }}
                        </p>
                        <p class="dn-caption mt-0.5">
                          @if (ds.unreleased_items > 0 && ds.latest_version) {
                            <span class="font-medium text-amber-600 dark:text-amber-300">
                              +{{ ds.unreleased_items }} new approved item{{ ds.unreleased_items === 1 ? '' : 's' }} since {{ ds.latest_version }}
                            </span>
                          } @else if (ds.latest_version) {
                            <span>Up to date with {{ ds.latest_version }}</span>
                          } @else {
                            <span>Ready to snapshot v1</span>
                          }
                        </p>
                      </div>
                    </td>

                    <!-- Label Classes -->
                    <td class="dn-td max-w-[240px]">
                      <div class="flex flex-wrap gap-1.5">
                        @for (cls of ds.classes.slice(0, 3); track cls.id) {
                          <span class="dn-chip !normal-case !tracking-normal !text-[11px]">
                            <span class="h-2 w-2 rounded-full shrink-0" [style.backgroundColor]="cls.color"></span>
                            {{ cls.name }}
                          </span>
                        }
                        @if (ds.classes.length > 3) {
                          <span class="dn-chip !text-[11px]">+{{ ds.classes.length - 3 }} more</span>
                        }
                        @if (ds.classes.length === 0) {
                          <span class="dn-caption">No classes</span>
                        }
                      </div>
                    </td>

                    <!-- Approved Data Counts -->
                    <td class="dn-td">
                      <div class="flex flex-wrap items-center gap-2">
                        <dn-status-badge [label]="ds.approved_items + ' approved'" tone="success" />
                        <span class="dn-caption dn-data-value">{{ ds.total_annotations }} labels</span>
                      </div>
                    </td>

                    <!-- Versions Summary & Expand Toggle -->
                    <td class="dn-td">
                      <div class="flex flex-wrap items-center gap-2">
                        @if (ds.latest_version) {
                          <span class="dn-code !font-bold !text-indigo-600 dark:!text-indigo-300">{{ ds.latest_version }}</span>
                        }
                        <button
                          type="button"
                          (click)="toggleVersionsRow(ds.project_id)"
                          class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs"
                          [attr.aria-expanded]="isVersionsExpanded(ds.project_id)"
                        >
                          <mat-icon class="!text-[15px] !h-4 !w-4">
                            {{ isVersionsExpanded(ds.project_id) ? 'expand_less' : 'expand_more' }}
                          </mat-icon>
                          {{ ds.versions.length }} {{ ds.versions.length === 1 ? 'version' : 'versions' }}
                        </button>
                      </div>
                    </td>

                    <!-- Project Actions -->
                    <td class="dn-td text-right">
                      <div class="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          (click)="inspectDataset(ds.project_id)"
                          [disabled]="inspectBusyId() === ds.project_id || ds.approved_items === 0"
                          class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                        >
                          <mat-icon class="!text-[15px] !h-4 !w-4">
                            {{ inspectBusyId() === ds.project_id ? 'hourglass_top' : 'visibility' }}
                          </mat-icon>
                          {{ inspectBusyId() === ds.project_id ? 'Loading...' : 'Inspect live' }}
                        </button>
                        <button
                          type="button"
                          (click)="openCreateVersionModal(ds)"
                          [disabled]="ds.approved_items === 0"
                          class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
                        >
                          <mat-icon class="!text-[15px] !h-4 !w-4">add_circle</mat-icon>
                          Create v{{ nextVersionNum(ds) }}
                        </button>
                      </div>
                    </td>
                  </tr>

                  @if (isVersionsExpanded(ds.project_id)) {
                    <tr class="bg-[var(--dn-surface-subtle)]/70">
                      <td colspan="5" class="p-3 sm:p-4 border-b border-[var(--dn-border)]">
                        <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface)] overflow-hidden">
                          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dn-border)] px-3.5 py-2.5 bg-[var(--dn-surface-subtle)]">
                            <div>
                              <p class="text-[11px] font-semibold uppercase tracking-wider text-[var(--dn-text-subtle)]">
                                Saved Versions — {{ ds.project_name }}
                              </p>
                              <p class="dn-caption">Immutable release snapshots available for download in YOLO ZIP, COCO, or JSON.</p>
                            </div>
                          </div>

                          @if (ds.versions.length === 0) {
                            <div class="px-4 py-4 text-xs text-[var(--dn-text-muted)]">
                              No versions saved yet. Click <strong>Create v1</strong> to save your first downloadable release snapshot.
                            </div>
                          } @else {
                            <div class="dn-table-wrap !border-0 !rounded-none">
                              <table class="dn-table min-w-[760px]">
                                <thead>
                                  <tr>
                                    <th class="dn-th">Version</th>
                                    <th class="dn-th">Items &amp; Labels</th>
                                    <th class="dn-th">Split</th>
                                    <th class="dn-th">Created &amp; Notes</th>
                                    <th class="dn-th text-right">Download &amp; Actions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  @for (ver of ds.versions; track ver.id) {
                                    <tr class="dn-tr">
                                      <td class="dn-td">
                                        <span class="dn-code !font-bold !text-indigo-600 dark:!text-indigo-300">{{ ver.version_tag }}</span>
                                      </td>
                                      <td class="dn-td text-xs font-medium">
                                        {{ ver.item_count }} items · {{ ver.annotation_count }} labels
                                      </td>
                                      <td class="dn-td">
                                        <span class="dn-chip !px-2 !py-0.5 !text-[10px]">
                                          {{ formatVersionSplit(ver) }}
                                        </span>
                                      </td>
                                      <td class="dn-td max-w-[240px]">
                                        <p class="text-xs text-[var(--dn-text-muted)] truncate" [title]="(ver.created_by_name || '') + (ver.notes ? ' · ' + ver.notes : '')">
                                          {{ ver.created_at | date: 'MMM d, y · h:mm a' }} · {{ ver.created_by_name }}
                                          @if (ver.notes) {
                                            · {{ ver.notes }}
                                          }
                                        </p>
                                      </td>
                                      <td class="dn-td text-right">
                                        <div class="inline-flex flex-wrap items-center justify-end gap-1.5">
                                          <button
                                            type="button"
                                            (click)="inspectVersion(ds.project_id, ver)"
                                            [disabled]="inspectBusyId() === ver.id"
                                            class="dn-btn dn-btn-ghost !px-2 !py-1 !text-[11px]"
                                            title="Inspect items in this version"
                                          >
                                            <mat-icon class="!text-[14px] !h-3.5 !w-3.5">visibility</mat-icon>
                                            Inspect
                                          </button>
                                          <button
                                            type="button"
                                            (click)="downloadVersionExport(ds.project_id, ds.project_slug, ver, 'yolo')"
                                            [disabled]="isVersionExportBusy(ver.id, 'yolo')"
                                            class="dn-btn dn-btn-primary !px-2.5 !py-1 !text-[11px]"
                                            title="Download YOLO ZIP archive with data.yaml, images, and labels folders"
                                          >
                                            <mat-icon class="!text-[13px] !h-3.5 !w-3.5">folder_zip</mat-icon>
                                            {{ isVersionExportBusy(ver.id, 'yolo') ? 'Zipping...' : 'YOLO ZIP' }}
                                          </button>
                                          <button
                                            type="button"
                                            (click)="downloadVersionExport(ds.project_id, ds.project_slug, ver, 'coco')"
                                            [disabled]="isVersionExportBusy(ver.id, 'coco')"
                                            class="dn-btn dn-btn-secondary !px-2 !py-1 !text-[11px]"
                                          >
                                            {{ isVersionExportBusy(ver.id, 'coco') ? '...' : 'COCO' }}
                                          </button>
                                          <button
                                            type="button"
                                            (click)="downloadVersionExport(ds.project_id, ds.project_slug, ver, 'json')"
                                            [disabled]="isVersionExportBusy(ver.id, 'json')"
                                            class="dn-btn dn-btn-secondary !px-2 !py-1 !text-[11px]"
                                          >
                                            {{ isVersionExportBusy(ver.id, 'json') ? '...' : 'JSON' }}
                                          </button>
                                          <button
                                            type="button"
                                            (click)="deleteVersion(ds.project_id, ver)"
                                            [disabled]="deletingVersionId() === ver.id"
                                            class="dn-btn dn-btn-danger !px-2 !py-1 !text-[11px]"
                                            [title]="'Delete ' + ver.version_tag"
                                            [attr.aria-label]="'Delete version ' + ver.version_tag"
                                          >
                                            <mat-icon class="!text-[14px] !h-3.5 !w-3.5">delete_outline</mat-icon>
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  }
                                </tbody>
                              </table>
                            </div>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <dn-modal
        [open]="detail() !== null"
        [title]="(detail()?.project_name ?? 'Dataset') + (detail()?.version_tag ? ' — ' + detail()!.version_tag : ' — Live approved items')"
        [subtitle]="detail() ? detail()!.items.length + ' verified item(s) with stored annotations.' : ''"
        (closed)="detail.set(null)"
      >
        @if (detail(); as d) {
          <div class="space-y-4 max-h-[65dvh] overflow-y-auto pr-1">
            @if (d.items.length === 0) {
              <dn-empty-state
                icon="inventory_2"
                title="No approved items"
                description="This dataset does not contain approved items yet."
              />
            } @else {
              @for (entry of d.items; track entry.data_item.id) {
                <article class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3 space-y-3">
                  <div class="relative bg-slate-950 rounded-lg overflow-hidden border border-slate-800">
                    <img
                      [src]="api.resolveAssetUrl(entry.data_item.file_url)"
                      [alt]="entry.data_item.file_name"
                      class="w-full max-h-72 object-contain"
                    />
                    <button
                      type="button"
                      (click)="timelineItemId.set(entry.data_item.id)"
                      class="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-slate-900/85 hover:bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white border border-white/15 shadow-sm transition-colors"
                      title="View timeline up to current stage"
                    >
                      <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
                      Timeline
                    </button>
                    <svg
                      viewBox="0 0 1000 1000"
                      preserveAspectRatio="none"
                      class="absolute inset-0 w-full h-full pointer-events-none"
                    >
                      @for (ann of entry.annotations; track ann.id) {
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
                          @for (kp of ann.geometry.keypoints; track $index) {
                            <circle
                              [attr.cx]="kp.x * 1000"
                              [attr.cy]="kp.y * 1000"
                              r="8"
                              [attr.fill]="ann.class_color"
                              stroke="#ffffff"
                              stroke-width="2"
                            />
                          }
                        }
                      }
                    </svg>
                  </div>
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <p class="text-sm font-medium truncate">{{ entry.data_item.file_name }}</p>
                        @if (entry.split) {
                          <dn-status-badge
                            [label]="entry.split.toUpperCase()"
                            [tone]="entry.split === 'train' ? 'info' : entry.split === 'valid' ? 'success' : 'warning'"
                          />
                        }
                      </div>
                      <p class="dn-caption mt-0.5">{{ entry.annotations.length }} label(s)</p>
                    </div>
                    <div class="flex flex-wrap justify-end gap-1.5">
                      @for (ann of entry.annotations.slice(0, 3); track ann.id) {
                        <span class="dn-chip !normal-case !tracking-normal">
                          <span class="h-1.5 w-1.5 rounded-full" [style.backgroundColor]="ann.class_color"></span>
                          {{ ann.class_name }}
                        </span>
                      }
                      @if (entry.annotations.length > 3) {
                        <span class="dn-chip">+{{ entry.annotations.length - 3 }}</span>
                      }
                      <button
                        type="button"
                        (click)="timelineItemId.set(entry.data_item.id)"
                        class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs"
                        title="View lifecycle timeline & attribution"
                        aria-label="View lifecycle timeline"
                      >
                        <mat-icon class="!text-[15px] !h-4 !w-4">history</mat-icon>
                        Timeline
                      </button>
                      @if (auth.isAdmin() && !d.version_tag) {
                        <button
                          type="button"
                          (click)="deleteDatasetItem(entry.data_item.id, entry.data_item.file_name)"
                          [disabled]="deletingItemId() === entry.data_item.id"
                          class="dn-btn dn-btn-danger !px-2 !py-1 !text-xs"
                          title="Delete item from dataset"
                          aria-label="Delete item from dataset"
                        >
                          <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                        </button>
                      }
                    </div>
                  </div>
                </article>
              }
            }
          </div>
        }
      </dn-modal>

      <dn-modal
        [open]="versionTarget() !== null"
        size="lg"
        [title]="versionTarget() ? 'Create Dataset Version v' + nextVersionNum(versionTarget()!) : 'Create Dataset Version'"
        [subtitle]="versionTarget()?.project_name || ''"
        (closed)="closeCreateVersionModal()"
      >
        @if (versionTarget(); as ds) {
          <form (ngSubmit)="submitCreateVersion()" class="space-y-4">
            <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3.5 text-xs space-y-1">
              <p class="font-semibold text-[var(--dn-text)]">
                Snapshot will include {{ ds.approved_items }} approved item{{ ds.approved_items === 1 ? '' : 's' }} ({{ ds.total_annotations }} label{{ ds.total_annotations === 1 ? '' : 's' }})
              </p>
              @if (ds.latest_version) {
                <p class="dn-caption">
                  Combines all existing items from {{ ds.latest_version }} plus {{ ds.unreleased_items }} newly approved item{{ ds.unreleased_items === 1 ? '' : 's' }}. Previous version {{ ds.latest_version }} remains untouched.
                </p>
              } @else {
                <p class="dn-caption">
                  Saves an immutable v1 snapshot with your chosen train / valid / test folder split.
                </p>
              }
            </div>

            <!-- Split Folders & Presets -->
            <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="text-xs font-semibold uppercase tracking-wider text-[var(--dn-text)]">Train / Valid / Test Split</p>
                  <p class="dn-caption">Toggle any combination of folders and adjust percentages below.</p>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <button type="button" (click)="applySplitPreset(100, 0, 0)" class="dn-btn dn-btn-secondary !px-2 !py-1 !text-[11px]">
                    100% Train
                  </button>
                  <button type="button" (click)="applySplitPreset(80, 20, 0)" class="dn-btn dn-btn-secondary !px-2 !py-1 !text-[11px]">
                    80/20 Train-Val
                  </button>
                  <button type="button" (click)="applySplitPreset(80, 0, 20)" class="dn-btn dn-btn-secondary !px-2 !py-1 !text-[11px]">
                    80/20 Train-Test
                  </button>
                  <button type="button" (click)="applySplitPreset(70, 20, 10)" class="dn-btn dn-btn-secondary !px-2 !py-1 !text-[11px]">
                    70/20/10
                  </button>
                </div>
              </div>

              <!-- Split combination toggles -->
              <div class="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  (click)="toggleSplit('train')"
                  class="rounded-xl border px-3 py-2 text-left transition-all"
                  [class.border-indigo-500]="splitEnabled().train"
                  [class.bg-indigo-500/10]="splitEnabled().train"
                  [class.border-[var(--dn-border)]]="!splitEnabled().train"
                  [class.opacity-60]="!splitEnabled().train"
                >
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold">Train</span>
                    <span class="dn-code !text-[11px]">{{ splitPct().train }}%</span>
                  </div>
                  <p class="dn-caption mt-0.5">{{ previewSplitCount('train', ds.approved_items) }} item(s)</p>
                </button>

                <button
                  type="button"
                  (click)="toggleSplit('valid')"
                  class="rounded-xl border px-3 py-2 text-left transition-all"
                  [class.border-emerald-500]="splitEnabled().valid"
                  [class.bg-emerald-500/10]="splitEnabled().valid"
                  [class.border-[var(--dn-border)]]="!splitEnabled().valid"
                  [class.opacity-60]="!splitEnabled().valid"
                >
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold">Valid</span>
                    <span class="dn-code !text-[11px]">{{ splitPct().valid }}%</span>
                  </div>
                  <p class="dn-caption mt-0.5">{{ previewSplitCount('valid', ds.approved_items) }} item(s)</p>
                </button>

                <button
                  type="button"
                  (click)="toggleSplit('test')"
                  class="rounded-xl border px-3 py-2 text-left transition-all"
                  [class.border-amber-500]="splitEnabled().test"
                  [class.bg-amber-500/10]="splitEnabled().test"
                  [class.border-[var(--dn-border)]]="!splitEnabled().test"
                  [class.opacity-60]="!splitEnabled().test"
                >
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold">Test</span>
                    <span class="dn-code !text-[11px]">{{ splitPct().test }}%</span>
                  </div>
                  <p class="dn-caption mt-0.5">{{ previewSplitCount('test', ds.approved_items) }} item(s)</p>
                </button>
              </div>

              <!-- Visual Proportional Bar -->
              <div class="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                @if (splitPct().train > 0) {
                  <div class="h-full bg-indigo-500 transition-all duration-150" [style.width.%]="splitPct().train"></div>
                }
                @if (splitPct().valid > 0) {
                  <div class="h-full bg-emerald-500 transition-all duration-150" [style.width.%]="splitPct().valid"></div>
                }
                @if (splitPct().test > 0) {
                  <div class="h-full bg-amber-500 transition-all duration-150" [style.width.%]="splitPct().test"></div>
                }
              </div>

              <!-- Interactive Sliders when 2 or more splits are enabled -->
              @if (activeSplitCount() >= 2) {
                <div class="space-y-3 pt-1">
                  @if (splitEnabled().train) {
                    <div>
                      <div class="flex justify-between text-xs mb-1">
                        <span class="font-medium text-indigo-600 dark:text-indigo-300">Train split</span>
                        <span class="font-mono font-semibold">{{ splitPct().train }}% ({{ previewSplitCount('train', ds.approved_items) }} items)</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        [ngModel]="splitPct().train"
                        (ngModelChange)="onSplitSliderChange('train', $event)"
                        name="sliderTrain"
                        class="w-full accent-indigo-500 cursor-pointer"
                      />
                    </div>
                  }
                  @if (splitEnabled().valid) {
                    <div>
                      <div class="flex justify-between text-xs mb-1">
                        <span class="font-medium text-emerald-600 dark:text-emerald-300">Valid split</span>
                        <span class="font-mono font-semibold">{{ splitPct().valid }}% ({{ previewSplitCount('valid', ds.approved_items) }} items)</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        [ngModel]="splitPct().valid"
                        (ngModelChange)="onSplitSliderChange('valid', $event)"
                        name="sliderValid"
                        class="w-full accent-emerald-500 cursor-pointer"
                      />
                    </div>
                  }
                  @if (splitEnabled().test && activeSplitCount() === 3) {
                    <div>
                      <div class="flex justify-between text-xs mb-1">
                        <span class="font-medium text-amber-600 dark:text-amber-300">Test split</span>
                        <span class="font-mono font-semibold">{{ splitPct().test }}% ({{ previewSplitCount('test', ds.approved_items) }} items)</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        [ngModel]="splitPct().test"
                        (ngModelChange)="onSplitSliderChange('test', $event)"
                        name="sliderTest"
                        class="w-full accent-amber-500 cursor-pointer"
                      />
                    </div>
                  }
                </div>
              } @else {
                <p class="text-xs text-[var(--dn-text-muted)]">
                  No split — 100% of items will be placed inside a single folder (<strong>{{ singleActiveSplitName() }}/images</strong> &amp; <strong>{{ singleActiveSplitName() }}/labels</strong>).
                </p>
              }

              <!-- YOLO Folder Structure Preview + Shuffle -->
              <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--dn-border)] pt-3">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="dn-caption mr-1">YOLO ZIP folders:</span>
                  <span class="dn-code !text-[10px]">data.yaml</span>
                  @if (splitEnabled().train) {
                    <span class="dn-code !text-[10px]">train/images+labels</span>
                  }
                  @if (splitEnabled().valid) {
                    <span class="dn-code !text-[10px]">valid/images+labels</span>
                  }
                  @if (splitEnabled().test) {
                    <span class="dn-code !text-[10px]">test/images+labels</span>
                  }
                </div>

                <label class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    name="splitShuffle"
                    [(ngModel)]="splitShuffle"
                    class="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Shuffle before split</span>
                </label>
              </div>
            </div>

            <div>
              <label class="dn-label" for="version-notes">Release notes <span class="font-normal text-[var(--dn-text-subtle)]">(optional)</span></label>
              <input
                id="version-notes"
                type="text"
                name="versionNotes"
                [(ngModel)]="versionNotes"
                placeholder="e.g., Added highway night samples"
                class="dn-input"
              />
            </div>

            <div class="flex justify-end gap-2 pt-1">
              <button type="button" (click)="closeCreateVersionModal()" [disabled]="creatingVersion()" class="dn-btn dn-btn-secondary">
                Cancel
              </button>
              <button type="submit" [disabled]="creatingVersion()" class="dn-btn dn-btn-primary">
                <mat-icon class="!text-[16px] !h-4 !w-4">save</mat-icon>
                {{ creatingVersion() ? 'Saving version...' : 'Save v' + nextVersionNum(ds) }}
              </button>
            </div>
          </form>
        }
      </dn-modal>

      <dn-item-timeline-modal
        [itemId]="timelineItemId()"
        (closed)="timelineItemId.set(null)"
        (itemUpdated)="onTimelineChanged()"
        (itemDeleted)="onTimelineChanged()"
      />
    </div>
  `,
})
export class DatasetsListComponent implements OnInit {
  private readonly datasetsService = inject(DatasetsService);
  private readonly contributionsService = inject(ContributionsService);
  protected readonly auth = inject(AuthService);
  protected readonly api = inject(ApiClientService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly datasets = signal<DatasetSummary[]>([]);
  protected readonly detail = signal<DatasetDetail | null>(null);
  protected readonly searchTerm = signal('');
  protected readonly modeFilter = signal<'all' | DatasetSummary['annotation_type']>('all');
  protected readonly inspectBusyId = signal<string | null>(null);
  protected readonly exportBusyKey = signal<string | null>(null);
  protected readonly expandedProjectIds = signal<Set<string>>(new Set());
  protected readonly deletingItemId = signal<string | null>(null);
  protected readonly deletingVersionId = signal<string | null>(null);
  protected readonly timelineItemId = signal<string | null>(null);
  protected readonly versionTarget = signal<DatasetSummary | null>(null);
  protected readonly creatingVersion = signal(false);
  protected readonly splitEnabled = signal<{ train: boolean; valid: boolean; test: boolean }>({
    train: true,
    valid: true,
    test: true,
  });
  protected readonly splitPct = signal<{ train: number; valid: number; test: number }>({
    train: 70,
    valid: 20,
    test: 10,
  });
  protected readonly activeSplitCount = computed(() => {
    const en = this.splitEnabled();
    return Number(en.train) + Number(en.valid) + Number(en.test);
  });
  protected splitShuffle = true;
  protected versionNotes = '';

  protected readonly filteredDatasets = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();
    const mode = this.modeFilter();
    return this.datasets().filter((ds) => {
      const matchesMode = mode === 'all' || ds.annotation_type === mode;
      const matchesQuery =
        !query ||
        ds.project_name.toLowerCase().includes(query) ||
        ds.classes.some((cls) => cls.name.toLowerCase().includes(query));
      return matchesMode && matchesQuery;
    });
  });

  ngOnInit(): void {
    this.loadDatasets();
  }

  protected isVersionsExpanded(projectId: string): boolean {
    return this.expandedProjectIds().has(projectId);
  }

  protected toggleVersionsRow(projectId: string): void {
    this.expandedProjectIds.update((cur) => {
      const next = new Set(cur);
      if (next.has(projectId)) {
        next.delete(projectId);
      } else {
        next.add(projectId);
      }
      return next;
    });
  }

  protected loadDatasets(): void {
    this.loading.set(true);
    this.error.set(null);
    this.datasetsService.listDatasets().subscribe({
      next: (list) => {
        this.datasets.set(list);
        this.loading.set(false);
        if (this.expandedProjectIds().size === 0) {
          const withVersions = list.find((d) => d.versions.length > 0);
          if (withVersions) {
            this.expandedProjectIds.set(new Set([withVersions.project_id]));
          }
        }
      },
      error: () => {
        this.error.set('The dataset list could not be retrieved. Check your connection and try again.');
        this.loading.set(false);
      },
    });
  }

  protected inspectDataset(projectId: string): void {
    this.inspectBusyId.set(projectId);
    this.datasetsService.getDatasetDetail(projectId).subscribe({
      next: (data) => {
        this.detail.set(data);
        this.inspectBusyId.set(null);
      },
      error: () => {
        this.inspectBusyId.set(null);
        this.toast.error('Could not load dataset details.');
      },
    });
  }

  protected onTimelineChanged(): void {
    const projectId = this.detail()?.project_id;
    if (projectId) {
      this.inspectDataset(projectId);
    }
    this.loadDatasets();
  }

  protected nextVersionNum(ds: DatasetSummary): number {
    if (!ds.versions || ds.versions.length === 0) return 1;
    return Math.max(...ds.versions.map((v) => v.version_number)) + 1;
  }

  protected openCreateVersionModal(ds: DatasetSummary): void {
    this.versionNotes = '';
    this.splitShuffle = true;
    this.applySplitPreset(70, 20, 10);
    this.versionTarget.set(ds);
  }

  protected closeCreateVersionModal(): void {
    if (this.creatingVersion()) return;
    this.versionTarget.set(null);
  }

  protected applySplitPreset(train: number, valid: number, test: number): void {
    this.splitEnabled.set({
      train: train > 0,
      valid: valid > 0,
      test: test > 0,
    });
    this.splitPct.set({ train, valid, test });
  }

  protected toggleSplit(key: 'train' | 'valid' | 'test'): void {
    const curEn = this.splitEnabled();
    const nextEn = { ...curEn, [key]: !curEn[key] };
    const enabledKeys = (['train', 'valid', 'test'] as const).filter((k) => nextEn[k]);
    if (enabledKeys.length === 0) return;

    this.splitEnabled.set(nextEn);
    if (enabledKeys.length === 1) {
      const only = enabledKeys[0];
      this.splitPct.set({
        train: only === 'train' ? 100 : 0,
        valid: only === 'valid' ? 100 : 0,
        test: only === 'test' ? 100 : 0,
      });
      return;
    }

    if (enabledKeys.length === 2) {
      const [first, second] = enabledKeys;
      const next = { train: 0, valid: 0, test: 0 };
      next[first] = 80;
      next[second] = 20;
      this.splitPct.set(next);
      return;
    }

    this.splitPct.set({ train: 70, valid: 20, test: 10 });
  }

  protected onSplitSliderChange(changedKey: 'train' | 'valid' | 'test', rawVal: number): void {
    const val = Math.max(0, Math.min(100, Math.round(Number(rawVal) || 0)));
    const en = this.splitEnabled();
    const others = (['train', 'valid', 'test'] as const).filter((k) => k !== changedKey && en[k]);
    if (others.length === 0) return;

    const cur = this.splitPct();
    const remaining = 100 - val;
    const next = { ...cur, [changedKey]: val };

    if (others.length === 1) {
      next[others[0]] = remaining;
      this.splitPct.set(next);
      return;
    }

    const [a, b] = others;
    const curOtherSum = cur[a] + cur[b];
    if (curOtherSum <= 0) {
      next[a] = Math.ceil(remaining / 2);
      next[b] = remaining - next[a];
    } else {
      next[a] = Math.round((remaining * cur[a]) / curOtherSum);
      next[b] = remaining - next[a];
    }
    this.splitPct.set(next);
  }

  protected singleActiveSplitName(): 'train' | 'valid' | 'test' {
    const en = this.splitEnabled();
    if (en.train) return 'train';
    if (en.valid) return 'valid';
    return 'test';
  }

  protected previewSplitCount(split: 'train' | 'valid' | 'test', total: number): number {
    if (total <= 0) return 0;
    const pct = this.splitPct();
    const buckets: Array<{ key: 'train' | 'valid' | 'test'; pct: number; cnt: number; rem: number }> = [
      { key: 'train', pct: pct.train, cnt: 0, rem: 0 },
      { key: 'valid', pct: pct.valid, cnt: 0, rem: 0 },
      { key: 'test', pct: pct.test, cnt: 0, rem: 0 },
    ];
    let assigned = 0;
    for (const b of buckets) {
      if (b.pct <= 0) continue;
      const exact = (total * b.pct) / 100;
      b.cnt = Math.floor(exact);
      b.rem = exact - b.cnt;
      assigned += b.cnt;
    }
    for (let left = total - assigned; left > 0; left--) {
      let best = -1;
      for (let i = 0; i < buckets.length; i++) {
        if (buckets[i].pct <= 0) continue;
        if (best === -1 || buckets[i].rem > buckets[best].rem) best = i;
      }
      if (best === -1) break;
      buckets[best].cnt++;
      buckets[best].rem = -1;
    }
    return buckets.find((b) => b.key === split)?.cnt ?? 0;
  }

  protected formatVersionSplit(ver: DatasetVersion): string {
    const parts: string[] = [];
    if (ver.train_percent > 0 || ver.train_count > 0) parts.push(`Train ${ver.train_percent}% (${ver.train_count})`);
    if (ver.valid_percent > 0 || ver.valid_count > 0) parts.push(`Valid ${ver.valid_percent}% (${ver.valid_count})`);
    if (ver.test_percent > 0 || ver.test_count > 0) parts.push(`Test ${ver.test_percent}% (${ver.test_count})`);
    return parts.join(' · ') || '100% Train';
  }

  protected submitCreateVersion(): void {
    const target = this.versionTarget();
    if (!target || this.creatingVersion()) return;
    const pct = this.splitPct();
    this.creatingVersion.set(true);
    this.datasetsService
      .createVersion(target.project_id, {
        notes: this.versionNotes.trim(),
        train_percent: pct.train,
        valid_percent: pct.valid,
        test_percent: pct.test,
        shuffle: this.splitShuffle,
      })
      .subscribe({
        next: (created) => {
          this.creatingVersion.set(false);
          this.versionTarget.set(null);
          this.versionNotes = '';
          this.expandedProjectIds.update((cur) => new Set(cur).add(target.project_id));
          this.toast.success(`Saved dataset ${created.version_tag} (${created.item_count} items).`);
          this.loadDatasets();
        },
        error: (err) => {
          this.creatingVersion.set(false);
          this.toast.error(err?.error?.message || 'Could not create dataset version.');
        },
      });
  }

  protected inspectVersion(projectId: string, ver: DatasetVersion): void {
    this.inspectBusyId.set(ver.id);
    this.datasetsService.getVersionDetail(projectId, ver.id).subscribe({
      next: (data) => {
        this.detail.set(data);
        this.inspectBusyId.set(null);
      },
      error: () => {
        this.inspectBusyId.set(null);
        this.toast.error(`Could not load ${ver.version_tag}.`);
      },
    });
  }

  protected downloadVersionExport(
    projectId: string,
    slug: string,
    ver: DatasetVersion,
    format: 'coco' | 'yolo' | 'json',
  ): void {
    const key = `ver:${ver.id}:${format}`;
    this.exportBusyKey.set(key);
    if (format === 'yolo') {
      this.datasetsService.exportVersionZip(projectId, ver.id).subscribe({
        next: (blob) => {
          this.triggerBlobDownload(blob, `${slug}-${ver.version_tag}-yolo.zip`);
          this.exportBusyKey.set(null);
          this.toast.success(`${ver.version_tag} YOLO ZIP downloaded.`);
        },
        error: () => {
          this.exportBusyKey.set(null);
          this.toast.error(`Could not export ${ver.version_tag} YOLO ZIP.`);
        },
      });
      return;
    }

    this.datasetsService.exportVersion(projectId, ver.id, format).subscribe({
      next: (payload) => {
        this.saveJsonDownload(payload, `${slug}-${ver.version_tag}-${format}.json`);
        this.exportBusyKey.set(null);
        this.toast.success(`${ver.version_tag} (${format.toUpperCase()}) downloaded.`);
      },
      error: () => {
        this.exportBusyKey.set(null);
        this.toast.error(`Could not export ${ver.version_tag} (${format.toUpperCase()}).`);
      },
    });
  }

  protected isVersionExportBusy(versionId: string, format: 'coco' | 'yolo' | 'json'): boolean {
    return this.exportBusyKey() === `ver:${versionId}:${format}`;
  }

  private saveJsonDownload(payload: unknown, filename: string): void {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    this.triggerBlobDownload(blob, filename);
  }

  private triggerBlobDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected toSvgPoints(points: Point2D[]): string {
    return points.map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`).join(' ');
  }

  protected formatMode(mode: string): string {
    return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected deleteVersion(projectId: string, ver: DatasetVersion): void {
    if (this.deletingVersionId()) return;
    this.confirmDialog.confirm(
      {
        title: `Delete dataset version ${ver.version_tag}?`,
        message: `This will permanently remove the saved ${ver.version_tag} snapshot (${ver.item_count} items). Underlying approved dataset images will stay untouched.`,
        confirmLabel: `Delete ${ver.version_tag}`,
      },
      () => {
        this.deletingVersionId.set(ver.id);
        this.datasetsService.deleteVersion(projectId, ver.id).subscribe({
          next: () => {
            this.deletingVersionId.set(null);
            if (this.detail()?.project_id === projectId && this.detail()?.version_tag === ver.version_tag) {
              this.detail.set(null);
            }
            this.toast.success(`Deleted dataset version ${ver.version_tag}.`);
            this.loadDatasets();
          },
          error: (err) => {
            this.deletingVersionId.set(null);
            this.toast.error(err?.error?.message || `Could not delete ${ver.version_tag}.`);
          },
        });
      },
    );
  }

  protected deleteDatasetItem(itemId: string, fileName: string): void {
    if (this.deletingItemId()) return;
    this.confirmDialog.confirm(
      {
        title: 'Delete dataset item?',
        message: `Permanently delete "${fileName}" and its annotations from the live dataset? This action cannot be undone.`,
        confirmLabel: 'Delete item',
      },
      () => {
        this.deletingItemId.set(itemId);
        this.contributionsService.deleteDataItem(itemId).subscribe({
          next: () => {
            this.deletingItemId.set(null);
            this.detail.update((d) =>
              d ? { ...d, items: d.items.filter((entry) => entry.data_item.id !== itemId) } : null,
            );
            this.loadDatasets();
            this.toast.success(`"${fileName}" removed from dataset.`);
          },
          error: (err) => {
            this.deletingItemId.set(null);
            this.toast.error(err?.error?.message || 'Could not remove dataset item.');
          },
        });
      },
    );
  }
}

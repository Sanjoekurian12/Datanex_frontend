import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ApiClientService } from '../../core/services/api-client.service';
import { ProjectAccessService } from '../../core/services/project-access.service';
import { ToastService } from '../../core/services/toast.service';
import { ContributionsService } from '../contributions/contributions.service';
import { ProjectsService } from '../projects/projects.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ItemTimelineModalComponent } from '../../shared/components/item-timeline-modal/item-timeline-modal.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { extractApiError } from '../../shared/models/api-response.model';
import {
  AnnotationMode,
  BBox,
  DataItem,
  DataItemWorkspace,
  GeometryPayload,
  Keypoint2D,
  Point2D,
  ProjectClass,
  ProjectReferenceImage,
} from '../../shared/models/platform.model';
import { AnnotationsService, SaveAnnotationInput } from './annotations.service';

interface WorkingAnnotation {
  uid: string;
  class_id: string;
  class_name: string;
  class_color: string;
  mode: AnnotationMode;
  geometry: GeometryPayload;
  notes?: string;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

type ActiveEditSession =
  | {
      kind: 'move-box';
      uid: string;
      startPointer: Point2D;
      originBBox: BBox;
    }
  | {
      kind: 'resize-box';
      uid: string;
      handle: ResizeHandle;
      originBBox: BBox;
    }
  | {
      kind: 'move-polygon';
      uid: string;
      startPointer: Point2D;
      originPolygon: Point2D[];
    }
  | {
      kind: 'move-vertex';
      uid: string;
      vertexIndex: number;
    }
  | {
      kind: 'move-keypoint';
      uid: string;
      kpIndex: number;
    };

@Component({
  selector: 'dn-annotation-studio',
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
  ],
  template: `
    <div class="dn-page dn-fade-in">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          (click)="goBackToQueue()"
          [disabled]="saving()"
          class="dn-btn dn-btn-ghost !px-0"
        >
          <mat-icon class="!text-[16px] !h-4 !w-4">arrow_back</mat-icon>
          Back to project queue
        </button>
        @if (workspace(); as ws) {
          <div class="flex flex-wrap items-center gap-2">
            @if (queueItems().length > 0) {
              <div class="inline-flex items-center rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface)] p-0.5 shadow-xs">
                <button
                  type="button"
                  (click)="goToPreviousImage()"
                  [disabled]="!prevItem() || saving()"
                  class="dn-btn dn-btn-ghost !px-2.5 !py-1 !text-xs disabled:opacity-40"
                  title="Previous image in queue"
                >
                  <mat-icon class="!text-[16px] !h-4 !w-4">chevron_left</mat-icon>
                  Previous
                </button>
                <span class="px-2.5 font-mono text-[11px] font-semibold text-[var(--dn-text-muted)]">
                  {{ currentQueueIndex() >= 0 ? currentQueueIndex() + 1 : 1 }} / {{ queueItems().length }}
                </span>
                <button
                  type="button"
                  (click)="goToNextImage()"
                  [disabled]="!nextItem() || saving()"
                  class="dn-btn dn-btn-ghost !px-2.5 !py-1 !text-xs disabled:opacity-40"
                  title="Next image in queue"
                >
                  Next
                  <mat-icon class="!text-[16px] !h-4 !w-4">chevron_right</mat-icon>
                </button>
              </div>
            }
            <button
              type="button"
              (click)="timelineItemId.set(ws.data_item.id)"
              class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs"
              title="View image timeline up to current stage"
            >
              <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
              Timeline
            </button>
            <dn-status-badge [label]="formatStatus(ws.data_item.status)" [tone]="statusTone(ws.data_item.status)" />
            @if (ws.data_item.assignment_batch_title) {
              <span class="dn-chip !text-[11px]">{{ ws.data_item.assignment_batch_title }}</span>
            }
          </div>
        }
      </div>

      @if (loading()) {
        <dn-loading-skeleton [count]="2" gridClass="grid-cols-1" />
      } @else if (loadError()) {
        <dn-empty-state
          icon="error"
          title="Workspace unavailable"
          [description]="loadError()"
          actionLabel="Retry"
          (actionClick)="loadWorkspace()"
        />
      } @else if (workspace(); as ws) {
        <dn-page-header
          [eyebrow]="ws.data_item.project_name || 'Annotation Studio'"
          [title]="ws.data_item.file_name"
          [subtitle]="'Mode: ' + formatMode(activeMode()) + ' · Image ' + ws.data_item.width + '×' + ws.data_item.height + ' · ' + workingAnnotations().length + ' label(s)'"
        >
        @if (returnTo() === 'reviews') {
          <button
            type="button"
            (click)="backToReviewQueue()"
            class="dn-btn dn-btn-secondary"
          >
            <mat-icon class="!text-[16px] !h-4 !w-4">arrow_back</mat-icon>
            Back to Review
          </button>
        }
        <button
          type="button"
          (click)="timelineItemId.set(ws.data_item.id)"
          class="dn-btn dn-btn-secondary"
          title="View lifecycle timeline up to current stage"
        >
          <mat-icon class="!text-[16px] !h-4 !w-4">history</mat-icon>
          Timeline
        </button>
        <button type="button" (click)="save(false)" [disabled]="saving()" class="dn-btn dn-btn-secondary">
          @if (saving() && pendingAction() === 'draft') { Saving... } @else { Save draft }
        </button>
        @if (draftQueueItems().length > 0) {
          <button
            type="button"
            (click)="openBulkSubmitModal()"
            [disabled]="saving() || bulkSubmitting()"
            class="dn-btn dn-btn-secondary"
            title="Select and submit multiple saved drafts for QA review"
          >
            <mat-icon class="!text-[16px] !h-4 !w-4">checklist</mat-icon>
            Bulk submit ({{ draftQueueItems().length }})
          </button>
        }
        <button
          type="button"
          (click)="save(true)"
          [disabled]="saving()"
          class="dn-btn dn-btn-primary !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
        >
          <mat-icon class="!text-[16px] !h-4 !w-4">send</mat-icon>
          @if (saving() && pendingAction() === 'submit') { Submitting... } @else { Submit for review }
        </button>
        @if (auth.isAdmin()) {
          <button
            type="button"
            (click)="save(false, true)"
            [disabled]="saving()"
            class="dn-btn dn-btn-primary"
            title="Save edited labels and approve directly into dataset"
          >
            <mat-icon class="!text-[16px] !h-4 !w-4">verified</mat-icon>
            @if (saving() && pendingAction() === 'approve') { Approving... } @else { Save &amp; Approve }
          </button>
        }
      </dn-page-header>

      @if (editingCollaboratorAnnotations()) {
        <div class="mb-4 rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-xs sm:text-sm text-violet-800 dark:text-violet-200 flex items-center gap-2">
          <mat-icon class="!text-[18px] !h-[18px] !w-[18px] shrink-0">admin_panel_settings</mat-icon>
          <span>
            Editing annotations submitted by <strong>{{ ws.data_item.annotated_by_name }}</strong>. Any edits you save or approve are logged with your attribution in the Image Timeline and User Activity.
          </span>
        </div>
      }

        @if (ws.data_item.annotation_review_note) {
          <div class="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            <strong>Reviewer feedback:</strong> {{ ws.data_item.annotation_review_note }}
          </div>
        }

        @if (bannerMessage()) {
          <div
            class="mb-4 rounded-xl border px-4 py-3 text-sm"
            [class.border-rose-500/30]="bannerTone() === 'error'"
            [class.bg-rose-500/10]="bannerTone() === 'error'"
            [class.text-rose-700]="bannerTone() === 'error'"
            [class.dark:text-rose-300]="bannerTone() === 'error'"
            [class.border-emerald-500/30]="bannerTone() === 'success'"
            [class.bg-emerald-500/10]="bannerTone() === 'success'"
            [class.text-emerald-700]="bannerTone() === 'success'"
            [class.dark:text-emerald-300]="bannerTone() === 'success'"
            [class.border-indigo-500/30]="bannerTone() === 'info'"
            [class.bg-indigo-500/10]="bannerTone() === 'info'"
            [class.text-indigo-700]="bannerTone() === 'info'"
            [class.dark:text-indigo-300]="bannerTone() === 'info'"
            role="status"
          >
            {{ bannerMessage() }}
          </div>
        }

        <div class="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-12">
          <section class="dn-card p-3 sm:p-4 xl:col-span-8 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dn-border)] pb-4">
              <div class="flex w-full sm:w-auto flex-wrap items-end gap-2.5 sm:gap-3">
                @if (auth.isAdmin()) {
                  <label class="block w-full sm:w-auto">
                    <span class="dn-label">Annotation mode (Admin)</span>
                    <select
                      [ngModel]="activeMode()"
                      (ngModelChange)="onModeSwitch($event)"
                      class="dn-select w-full sm:!w-auto sm:min-w-[215px]"
                    >
                      <option value="object_detection">Object detection (box)</option>
                      <option value="image_segmentation">Segmentation (polygon)</option>
                      <option value="keypoint_detection">Keypoint detection</option>
                      <option value="image_classification">Image classification</option>
                    </select>
                  </label>
                } @else {
                  <div class="space-y-1">
                    <span class="dn-label !mb-0">Annotation mode</span>
                    <div class="dn-chip !px-3 !py-1.5 normal-case tracking-normal">
                      <mat-icon class="!text-[14px] !h-3.5 !w-3.5 text-[var(--dn-text-subtle)]">lock</mat-icon>
                      <span>{{ formatMode(activeMode()) }}</span>
                    </div>
                  </div>
                }

                <span class="dn-chip font-mono normal-case tracking-normal">
                  x {{ pointerPos().x.toFixed(3) }} · y {{ pointerPos().y.toFixed(3) }}
                </span>

                <span class="dn-chip !text-[11px] !border-indigo-500/25 !bg-indigo-500/10 !text-indigo-700 dark:!text-indigo-300">
                  <mat-icon class="!text-[14px] !h-3.5 !w-3.5">crop_free</mat-icon>
                  Click any outline to resize or crop
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                @if (activeMode() === 'image_segmentation' && draftPolygon().length > 0) {
                  <button
                    type="button"
                    (click)="finishPolygon()"
                    [disabled]="draftPolygon().length < 3"
                    class="dn-btn dn-btn-primary !bg-cyan-600 !border-cyan-600 hover:!bg-cyan-500"
                  >
                    Complete polygon ({{ draftPolygon().length }})
                  </button>
                  <button type="button" (click)="draftPolygon.set([])" class="dn-btn dn-btn-secondary">Cancel</button>
                }
                @if (activeMode() === 'keypoint_detection' && draftKeypoints().length > 0) {
                  <button
                    type="button"
                    (click)="finishKeypoints()"
                    class="dn-btn dn-btn-primary !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
                  >
                    Save keypoint set ({{ draftKeypoints().length }})
                  </button>
                  <button type="button" (click)="draftKeypoints.set([])" class="dn-btn dn-btn-secondary">Clear</button>
                }
              </div>
            </div>

            <div class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="dn-label !mb-0">Active class (for new labels)</span>
                @if (activeMode() === 'image_classification' && selectedClass()) {
                  <button type="button" (click)="addClassificationLabel()" class="dn-btn dn-btn-secondary">
                    <mat-icon class="!text-[16px] !h-4 !w-4">add</mat-icon>
                    Assign image class
                  </button>
                }
              </div>
              <div class="flex flex-wrap gap-2">
                @for (cls of ws.classes; track cls.id) {
                  <button
                    type="button"
                    (click)="selectClass(cls)"
                    class="dn-chip !px-3 !py-1.5 normal-case tracking-normal border transition-all"
                    [style.borderColor]="selectedClass()?.id === cls.id ? cls.color : 'var(--dn-border)'"
                    [style.backgroundColor]="selectedClass()?.id === cls.id ? cls.color + '1a' : 'var(--dn-surface-subtle)'"
                    [style.color]="selectedClass()?.id === cls.id ? 'var(--dn-text)' : 'var(--dn-text-muted)'"
                  >
                    <span class="h-2.5 w-2.5 rounded-full" [style.backgroundColor]="cls.color"></span>
                    {{ cls.name }}
                  </button>
                }
              </div>

              @if (hasGuideContent()) {
                <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-3 py-2">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      (click)="guideExpanded.set(!guideExpanded())"
                      class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--dn-text)] hover:text-indigo-500"
                    >
                      <mat-icon class="!text-[16px] !h-4 !w-4 text-indigo-500">menu_book</mat-icon>
                      <span>
                        @if (selectedClass(); as sc) {
                          {{ sc.name }} Guide
                        } @else {
                          Annotation Guide
                        }
                      </span>
                      <mat-icon class="!text-[15px] !h-4 !w-4 text-[var(--dn-text-subtle)]">
                        {{ guideExpanded() ? 'expand_less' : 'expand_more' }}
                      </mat-icon>
                    </button>
                    <span class="text-[11px] text-[var(--dn-text-muted)]">
                      {{ (selectedClass()?.reference_images?.length ?? 0) + (ws.guideline_images?.length ?? 0) }} reference example(s)
                    </span>
                  </div>

                  @if (guideExpanded()) {
                    <div class="mt-2.5 space-y-2.5 border-t border-[var(--dn-border)] pt-2.5 text-xs">
                      @if (selectedClass(); as sc) {
                        @if (sc.description || (sc.reference_images?.length ?? 0) > 0) {
                          <div class="space-y-2">
                            <p class="font-semibold text-[var(--dn-text)]">
                              Class: {{ sc.name }}
                            </p>
                            @if (sc.description) {
                              <p class="text-[var(--dn-text-muted)] whitespace-pre-line">{{ sc.description }}</p>
                            }
                            @if ((sc.reference_images?.length ?? 0) > 0) {
                              <div class="flex flex-wrap gap-2">
                                @for (ref of sc.reference_images ?? []; track ref.id) {
                                  <button
                                    type="button"
                                    (click)="studioPreviewImage.set({ image: ref, label: sc.name })"
                                    class="group relative h-14 w-16 overflow-hidden rounded-lg border border-[var(--dn-border)] bg-slate-950"
                                    [title]="ref.caption || ref.file_name"
                                  >
                                    <img [src]="api.resolveAssetUrl(ref.file_url)" [alt]="ref.caption || sc.name" class="h-full w-full object-cover" />
                                  </button>
                                }
                              </div>
                            }
                          </div>
                        }
                      }

                      @if (ws.project_guidelines || (ws.guideline_images?.length ?? 0) > 0) {
                        <div class="space-y-1.5 border-t border-[var(--dn-border)] pt-2">
                          <p class="font-semibold text-[var(--dn-text)]">Project Guidelines</p>
                          @if (ws.project_guidelines) {
                            <p class="text-[var(--dn-text-muted)] whitespace-pre-line">{{ ws.project_guidelines }}</p>
                          }
                          @if ((ws.guideline_images?.length ?? 0) > 0) {
                            <div class="flex flex-wrap gap-2 pt-1">
                              @for (gimg of ws.guideline_images ?? []; track gimg.id) {
                                <button
                                  type="button"
                                  (click)="studioPreviewImage.set({ image: gimg, label: 'Project Guideline' })"
                                  class="h-14 w-16 overflow-hidden rounded-lg border border-[var(--dn-border)] bg-slate-950"
                                  [title]="gimg.caption || gimg.file_name"
                                >
                                  <img [src]="api.resolveAssetUrl(gimg.file_url)" [alt]="gimg.caption || gimg.file_name" class="h-full w-full object-cover" />
                                </button>
                              }
                            </div>
                          }
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            </div>

            <div class="rounded-2xl border border-[var(--dn-border)] bg-slate-950 p-1.5 sm:p-2 overflow-visible">
              <div class="flex min-h-[240px] sm:min-h-[360px] items-center justify-center">
                <div
                  #canvasBox
                  class="relative inline-block max-w-full select-none touch-none"
                  [class.cursor-crosshair]="activeMode() !== 'image_classification' && !polygonCloseHot()"
                  [class.cursor-pointer]="polygonCloseHot()"
                  (pointerdown)="onCanvasPointerDown($event)"
                  (pointermove)="onCanvasPointerMove($event)"
                  (pointerup)="onCanvasPointerUp($event)"
                  (pointerleave)="onCanvasPointerLeave()"
                  (dblclick)="onCanvasDoubleClick()"
                >
                  <img
                    [src]="api.resolveAssetUrl(ws.data_item.file_url)"
                    [alt]="ws.data_item.file_name"
                    draggable="false"
                    class="pointer-events-none block max-h-[55dvh] sm:max-h-[68vh] w-auto max-w-full select-none rounded-xl"
                  />

                  <svg
                    viewBox="0 0 1000 1000"
                    preserveAspectRatio="none"
                    class="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    @for (ann of workingAnnotations(); track ann.uid) {
                      @let isSelected = selectedAnnUid() === ann.uid;
                      @let blockOutlineHits = draftPolygon().length > 0;

                      <!-- Bounding Box -->
                      @if (ann.geometry.bbox; as b) {
                        <g>
                          <!-- Translucent fill + visible border (interior drags only when already selected) -->
                          <rect
                            [attr.x]="b.x * 1000"
                            [attr.y]="b.y * 1000"
                            [attr.width]="b.width * 1000"
                            [attr.height]="b.height * 1000"
                            [attr.stroke]="isSelected ? '#ffffff' : ann.class_color"
                            [attr.fill]="ann.class_color + (isSelected ? '38' : '1f')"
                            [attr.stroke-width]="isSelected ? 3.5 : 2.5"
                            [attr.stroke-dasharray]="isSelected ? '6 3' : null"
                            vector-effect="non-scaling-stroke"
                            [attr.pointer-events]="blockOutlineHits ? 'none' : isSelected ? 'all' : 'none'"
                            [class.cursor-move]="isSelected"
                            (pointerdown)="onStartMoveBox($event, ann)"
                          />
                          <!-- Generous outline hit-target so clicking any edge enables crop/resize immediately -->
                          @if (!blockOutlineHits) {
                            <rect
                              [attr.x]="b.x * 1000"
                              [attr.y]="b.y * 1000"
                              [attr.width]="b.width * 1000"
                              [attr.height]="b.height * 1000"
                              fill="none"
                              stroke="transparent"
                              stroke-width="14"
                              vector-effect="non-scaling-stroke"
                              pointer-events="stroke"
                              class="cursor-pointer"
                              (pointerdown)="onStartMoveBox($event, ann)"
                            />
                          }

                          @if (isSelected) {
                            @for (h of boxHandles(b); track h.handle) {
                              <rect
                                [attr.x]="h.x * 1000 - 7"
                                [attr.y]="h.y * 1000 - 7"
                                width="14"
                                height="14"
                                rx="2.5"
                                fill="#ffffff"
                                [attr.stroke]="ann.class_color"
                                stroke-width="2.5"
                                vector-effect="non-scaling-stroke"
                                pointer-events="all"
                                [style.cursor]="h.cursor"
                                (pointerdown)="onStartResizeBox($event, ann, h.handle)"
                              />
                            }
                          }
                        </g>
                      }

                      <!-- Segmentation Polygon -->
                      @if (ann.geometry.polygon && ann.geometry.polygon.length >= 3) {
                        <g>
                          <polygon
                            [attr.points]="toSvgPoints(ann.geometry.polygon)"
                            [attr.stroke]="isSelected ? '#ffffff' : ann.class_color"
                            [attr.fill]="ann.class_color + (isSelected ? '4d' : '30')"
                            [attr.stroke-width]="isSelected ? 3.5 : 2.5"
                            vector-effect="non-scaling-stroke"
                            [attr.pointer-events]="blockOutlineHits ? 'none' : isSelected ? 'all' : 'none'"
                            [class.cursor-move]="isSelected"
                            (pointerdown)="onStartMovePolygon($event, ann)"
                          />
                          @if (!blockOutlineHits) {
                            <polygon
                              [attr.points]="toSvgPoints(ann.geometry.polygon)"
                              fill="none"
                              stroke="transparent"
                              stroke-width="14"
                              vector-effect="non-scaling-stroke"
                              pointer-events="stroke"
                              class="cursor-pointer"
                              (pointerdown)="onStartMovePolygon($event, ann)"
                            />
                          }

                          @if (isSelected) {
                            @for (mid of polygonMidpoints(ann.geometry.polygon); track mid.insertAt) {
                              <circle
                                [attr.cx]="mid.x * 1000"
                                [attr.cy]="mid.y * 1000"
                                r="5.5"
                                fill="rgba(15,23,42,0.85)"
                                stroke="#38bdf8"
                                stroke-width="2"
                                pointer-events="all"
                                class="cursor-copy"
                                (pointerdown)="onInsertPolygonVertex($event, ann, mid.insertAt, mid)"
                              />
                            }
                            @for (pt of ann.geometry.polygon; track $index; let vIdx = $index) {
                              <circle
                                [attr.cx]="pt.x * 1000"
                                [attr.cy]="pt.y * 1000"
                                r="8"
                                fill="#ffffff"
                                [attr.stroke]="ann.class_color"
                                stroke-width="3"
                                pointer-events="all"
                                class="cursor-grab"
                                (pointerdown)="onStartMoveVertex($event, ann, vIdx)"
                                (dblclick)="onRemovePolygonVertex($event, ann, vIdx)"
                              />
                            }
                          }
                        </g>
                      }

                      <!-- Keypoints -->
                      @if (ann.geometry.keypoints && ann.geometry.keypoints.length > 0) {
                        <g>
                          @for (kp of ann.geometry.keypoints; track $index; let kpIdx = $index) {
                            <circle
                              [attr.cx]="kp.x * 1000"
                              [attr.cy]="kp.y * 1000"
                              [attr.r]="isSelected ? 9 : 7"
                              [attr.fill]="ann.class_color"
                              [attr.stroke]="isSelected ? '#ffffff' : '#e2e8f0'"
                              [attr.stroke-width]="isSelected ? 3 : 2"
                              [attr.pointer-events]="blockOutlineHits ? 'none' : 'all'"
                              class="cursor-grab"
                              (pointerdown)="onStartMoveKeypoint($event, ann, kpIdx)"
                            />
                          }
                        </g>
                      }
                    }

                    <!-- Live box drag preview -->
                    @if (dragPreviewBox(); as preview) {
                      <rect
                        [attr.x]="preview.x * 1000"
                        [attr.y]="preview.y * 1000"
                        [attr.width]="preview.width * 1000"
                        [attr.height]="preview.height * 1000"
                        [attr.stroke]="selectedClass()?.color || '#6366f1'"
                        fill="rgba(99,102,241,0.18)"
                        stroke-dasharray="6 4"
                        stroke-width="3"
                        vector-effect="non-scaling-stroke"
                        class="pointer-events-none"
                      />
                    }

                    <!-- Live polygon draft -->
                    @if (draftPolygon().length > 0) {
                      @if (draftPolygonPreviewPoints().length >= 3) {
                        <polygon
                          [attr.points]="toSvgPoints(draftPolygonPreviewPoints())"
                          [attr.fill]="selectedClass()?.color || '#06b6d4'"
                          fill-opacity="0.14"
                          stroke="none"
                          class="pointer-events-none"
                        />
                      }
                      <polyline
                        [attr.points]="toSvgPoints(draftPolygon())"
                        [attr.stroke]="selectedClass()?.color || '#06b6d4'"
                        fill="none"
                        stroke-width="3"
                        vector-effect="non-scaling-stroke"
                        class="pointer-events-none"
                      />
                      @if (canvasPointerActive()) {
                        <line
                          [attr.x1]="draftPolygon()[draftPolygon().length - 1].x * 1000"
                          [attr.y1]="draftPolygon()[draftPolygon().length - 1].y * 1000"
                          [attr.x2]="draftPolygonEndPoint().x * 1000"
                          [attr.y2]="draftPolygonEndPoint().y * 1000"
                          [attr.stroke]="selectedClass()?.color || '#06b6d4'"
                          [attr.stroke-width]="polygonCloseHot() ? 3 : 2.5"
                          [attr.stroke-dasharray]="polygonCloseHot() ? null : '7 5'"
                          [attr.stroke-opacity]="polygonCloseHot() ? 0.95 : 0.85"
                          vector-effect="non-scaling-stroke"
                          class="pointer-events-none"
                        />
                      }
                      @for (pt of draftPolygon(); track $index) {
                        @if ($index === 0 && draftPolygon().length >= 3) {
                          <circle
                            [attr.cx]="pt.x * 1000"
                            [attr.cy]="pt.y * 1000"
                            [attr.r]="polygonCloseHot() ? 18 : 12"
                            [attr.fill]="selectedClass()?.color || '#06b6d4'"
                            [attr.fill-opacity]="polygonCloseHot() ? 0.28 : 0.12"
                            [attr.stroke]="selectedClass()?.color || '#06b6d4'"
                            [attr.stroke-width]="polygonCloseHot() ? 2.5 : 1.5"
                            [attr.stroke-dasharray]="polygonCloseHot() ? null : '4 3'"
                            vector-effect="non-scaling-stroke"
                            class="pointer-events-none transition-all duration-100"
                          />
                          <circle
                            [attr.cx]="pt.x * 1000"
                            [attr.cy]="pt.y * 1000"
                            [attr.r]="polygonCloseHot() ? 11 : 7"
                            [attr.fill]="polygonCloseHot() ? '#ffffff' : (selectedClass()?.color || '#06b6d4')"
                            [attr.stroke]="polygonCloseHot() ? (selectedClass()?.color || '#06b6d4') : '#ffffff'"
                            [attr.stroke-width]="polygonCloseHot() ? 3.5 : 2"
                            vector-effect="non-scaling-stroke"
                            class="pointer-events-none transition-all duration-100"
                          />
                        } @else {
                          <circle
                            [attr.cx]="pt.x * 1000"
                            [attr.cy]="pt.y * 1000"
                            r="6"
                            [attr.fill]="selectedClass()?.color || '#06b6d4'"
                            stroke="#ffffff"
                            stroke-width="2"
                            vector-effect="non-scaling-stroke"
                            class="pointer-events-none"
                          />
                        }
                      }
                    }

                    <!-- Live keypoints draft -->
                    @for (kp of draftKeypoints(); track $index) {
                      <circle
                        [attr.cx]="kp.x * 1000"
                        [attr.cy]="kp.y * 1000"
                        r="7"
                        [attr.fill]="selectedClass()?.color || '#10b981'"
                        stroke="#ffffff"
                        stroke-width="2"
                        class="pointer-events-none"
                      />
                    }
                  </svg>

                  <!-- Floating Crisp Label Pills + Inline Class Switcher Dropdowns -->
                  @for (ann of workingAnnotations(); track ann.uid) {
                    @let anchor = labelAnchor(ann);
                    @if (anchor) {
                      <div
                        class="pointer-events-auto absolute z-20"
                        [style.left.%]="anchor.x * 100"
                        [style.top.%]="anchor.y * 100"
                        [style.transform]="anchor.inside ? 'translate(2px, 2px)' : 'translate(0, calc(-100% - 2px))'"
                        (pointerdown)="$event.stopPropagation()"
                      >
                        <div
                          class="inline-flex items-center rounded-md text-[11px] font-semibold text-white shadow-md ring-1 ring-black/25 transition-colors"
                          [style.backgroundColor]="ann.class_color"
                        >
                          <button
                            type="button"
                            (click)="selectAnnotationForEdit(ann.uid)"
                            class="px-2 py-0.5 leading-tight hover:brightness-110 focus:outline-none"
                            title="Select annotation to move or resize"
                          >
                            {{ ann.class_name }}
                          </button>
                          <button
                            type="button"
                            (click)="toggleLabelMenu(ann.uid)"
                            class="inline-flex items-center justify-center border-l border-white/25 px-1 py-0.5 hover:bg-black/20 rounded-r-md focus:outline-none"
                            [attr.aria-label]="'Change class for ' + ann.class_name"
                            title="Change label class"
                          >
                            <mat-icon class="!text-[14px] !h-3.5 !w-3.5 leading-none">expand_more</mat-icon>
                          </button>
                        </div>

                        @if (openLabelMenuUid() === ann.uid) {
                          <div
                            class="absolute top-full mt-1 w-44 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface)] p-1 shadow-xl z-30"
                            [class.right-0]="anchor.x > 0.55"
                            [class.left-0]="anchor.x <= 0.55"
                          >
                            @for (cls of ws.classes; track cls.id) {
                              <button
                                type="button"
                                (click)="changeAnnotationClass(ann.uid, cls.id)"
                                class="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--dn-text)] hover:bg-[var(--dn-surface-subtle)] transition-colors"
                              >
                                <span class="flex items-center gap-2 min-w-0">
                                  <span class="h-2.5 w-2.5 shrink-0 rounded-full" [style.backgroundColor]="cls.color"></span>
                                  <span class="truncate">{{ cls.name }}</span>
                                </span>
                                @if (cls.id === ann.class_id) {
                                  <mat-icon class="!text-[14px] !h-3.5 !w-3.5 text-indigo-500">check</mat-icon>
                                }
                              </button>
                            }
                          </div>
                        }
                      </div>
                    }
                  }
                </div>
              </div>
            </div>

            <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-4 py-3">
              <p class="dn-help-text !mt-0">
                @switch (activeMode()) {
                  @case ('object_detection') { Drag on the image to draw a bounding box. Click any box outline to resize/crop or drag it, and click the ▾ arrow beside a label name to change its class. }
                  @case ('image_segmentation') { Click to place polygon points and double-click to finish. Click any existing polygon outline to adjust vertices or change its class via ▾. }
                  @case ('keypoint_detection') { Click to place keypoints, then save the set. Drag any placed keypoint to reposition or click ▾ beside its label to change class. }
                  @case ('image_classification') { Select a class and assign it as an image-level label, or switch existing labels via ▾. }
                }
              </p>
            </div>
          </section>

          <aside class="dn-card p-4 sm:p-5 xl:col-span-4 flex flex-col gap-5">
            <!-- Selected Annotation Editor -->
            @if (selectedAnnotation(); as sel) {
              <div class="rounded-xl border border-indigo-500/40 bg-indigo-500/5 p-4 space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                    Edit Selected Label
                  </span>
                  <button
                    type="button"
                    (click)="selectedAnnUid.set(null)"
                    class="text-xs text-slate-400 hover:text-slate-200"
                  >
                    Done
                  </button>
                </div>

                <div>
                  <label class="dn-label">Class</label>
                  <select
                    [ngModel]="sel.class_id"
                    (ngModelChange)="updateSelectedClass($event)"
                    class="dn-select !py-1.5 !text-xs"
                  >
                    @for (cls of ws.classes; track cls.id) {
                      <option [value]="cls.id">{{ cls.name }}</option>
                    }
                  </select>
                </div>

                @if (sel.geometry.bbox; as b) {
                  <div class="grid grid-cols-2 gap-2">
                    <label class="block">
                      <span class="dn-label">X</span>
                      <input
                        type="number"
                        step="0.005"
                        min="0"
                        max="1"
                        [ngModel]="b.x"
                        (ngModelChange)="updateSelectedBBoxField('x', $event)"
                        class="dn-input !py-1 !text-xs font-mono"
                      />
                    </label>
                    <label class="block">
                      <span class="dn-label">Y</span>
                      <input
                        type="number"
                        step="0.005"
                        min="0"
                        max="1"
                        [ngModel]="b.y"
                        (ngModelChange)="updateSelectedBBoxField('y', $event)"
                        class="dn-input !py-1 !text-xs font-mono"
                      />
                    </label>
                    <label class="block">
                      <span class="dn-label">Width</span>
                      <input
                        type="number"
                        step="0.005"
                        min="0.01"
                        max="1"
                        [ngModel]="b.width"
                        (ngModelChange)="updateSelectedBBoxField('width', $event)"
                        class="dn-input !py-1 !text-xs font-mono"
                      />
                    </label>
                    <label class="block">
                      <span class="dn-label">Height</span>
                      <input
                        type="number"
                        step="0.005"
                        min="0.01"
                        max="1"
                        [ngModel]="b.height"
                        (ngModelChange)="updateSelectedBBoxField('height', $event)"
                        class="dn-input !py-1 !text-xs font-mono"
                      />
                    </label>
                  </div>
                }

                <label class="block">
                  <span class="dn-label">Notes</span>
                  <input
                    type="text"
                    [ngModel]="sel.notes || ''"
                    (ngModelChange)="updateSelectedNotes($event)"
                    placeholder="Optional label note..."
                    class="dn-input !py-1.5 !text-xs"
                  />
                </label>

                <button
                  type="button"
                  (click)="removeAnnotation(sel.uid)"
                  class="dn-btn dn-btn-danger w-full !py-1.5 !text-xs"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                  Delete selected label
                </button>
              </div>
            }

            <div>
              <div class="flex items-center justify-between gap-3">
                <div>
                  <h2 class="text-base font-semibold text-[var(--dn-text)]">Created labels</h2>
                  <p class="dn-caption mt-1">Click a label to select, move, resize, or edit it.</p>
                </div>
                <dn-status-badge [label]="workingAnnotations().length + ' label(s)'" tone="info" />
              </div>

              @if (workingAnnotations().length === 0) {
                <div class="mt-4 rounded-xl border border-dashed border-[var(--dn-border-strong)] bg-[var(--dn-surface-subtle)] px-4 py-8 text-center">
                  <p class="text-sm font-medium text-[var(--dn-text)]">No labels yet</p>
                  <p class="dn-caption mt-1">Use Draw mode on the canvas to create the first annotation.</p>
                </div>
              } @else {
                <div class="mt-3 space-y-2 overflow-y-auto pr-1 xl:max-h-[42vh]">
                  @for (ann of workingAnnotations(); track ann.uid) {
                    <div
                      (click)="selectAnnotationForEdit(ann.uid)"
                      class="rounded-xl border p-3 cursor-pointer transition-colors"
                      [class.border-indigo-500]="selectedAnnUid() === ann.uid"
                      [class.bg-indigo-500/10]="selectedAnnUid() === ann.uid"
                      [class.border-[var(--dn-border)]]="selectedAnnUid() !== ann.uid"
                      [class.bg-[var(--dn-surface-subtle)]]="selectedAnnUid() !== ann.uid"
                    >
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0 flex-1">
                          <div class="relative inline-flex items-center gap-1.5">
                            <span class="h-2.5 w-2.5 shrink-0 rounded-full" [style.backgroundColor]="ann.class_color"></span>
                            <p class="truncate text-sm font-medium text-[var(--dn-text)]">{{ ann.class_name }}</p>
                            <button
                              type="button"
                              (click)="$event.stopPropagation(); toggleSideLabelMenu(ann.uid)"
                              class="inline-flex h-5 w-5 items-center justify-center rounded-md border border-[var(--dn-border)] bg-[var(--dn-surface)] text-[var(--dn-text-muted)] hover:text-[var(--dn-text)] hover:border-indigo-500/40 transition-colors"
                              [attr.aria-label]="'Change class for ' + ann.class_name"
                              title="Change label class"
                            >
                              <mat-icon class="!text-[14px] !h-3.5 !w-3.5">expand_more</mat-icon>
                            </button>

                            @if (openSideMenuUid() === ann.uid) {
                              <div
                                (click)="$event.stopPropagation()"
                                class="absolute left-0 top-6 z-30 w-44 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface)] p-1 shadow-xl"
                              >
                                @for (cls of ws.classes; track cls.id) {
                                  <button
                                    type="button"
                                    (click)="changeAnnotationClass(ann.uid, cls.id)"
                                    class="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--dn-text)] hover:bg-[var(--dn-surface-subtle)] transition-colors"
                                  >
                                    <span class="flex items-center gap-2 min-w-0">
                                      <span class="h-2.5 w-2.5 shrink-0 rounded-full" [style.backgroundColor]="cls.color"></span>
                                      <span class="truncate">{{ cls.name }}</span>
                                    </span>
                                    @if (cls.id === ann.class_id) {
                                      <mat-icon class="!text-[14px] !h-3.5 !w-3.5 text-indigo-500">check</mat-icon>
                                    }
                                  </button>
                                }
                              </div>
                            }
                          </div>
                          <p class="mt-1 font-mono text-[11px] text-[var(--dn-text-muted)]">{{ formatGeometrySummary(ann) }}</p>
                        </div>
                        <button
                          type="button"
                          (click)="$event.stopPropagation(); removeAnnotation(ann.uid)"
                          class="dn-icon-btn !h-7 !w-7"
                          aria-label="Delete label"
                        >
                          <mat-icon class="!text-[16px] !h-4 !w-4">delete_outline</mat-icon>
                        </button>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>

            <div class="mt-auto border-t border-[var(--dn-border)] pt-3">
              <p class="dn-help-text !mt-0">
                Shortcuts: <code class="dn-code">Esc</code> Deselect · <code class="dn-code">Del</code> Delete selected
              </p>
            </div>
          </aside>
        </div>
      }

      <dn-modal
        [open]="studioPreviewImage() !== null"
        [title]="studioPreviewImage()?.label || 'Reference Example'"
        [subtitle]="studioPreviewImage()?.image?.caption || studioPreviewImage()?.image?.file_name || ''"
        (closed)="studioPreviewImage.set(null)"
      >
        @if (studioPreviewImage(); as prev) {
          <div class="space-y-2">
            <div class="overflow-hidden rounded-xl border border-[var(--dn-border)] bg-slate-950">
              <img
                [src]="api.resolveAssetUrl(prev.image.file_url)"
                [alt]="prev.image.caption || prev.image.file_name"
                class="mx-auto max-h-[65vh] w-auto object-contain"
              />
            </div>
            @if (prev.image.caption) {
              <p class="text-xs text-[var(--dn-text-muted)]">{{ prev.image.caption }}</p>
            }
          </div>
        }
      </dn-modal>

      <dn-modal
        [open]="bulkSubmitModalOpen()"
        title="Bulk Submit Annotated Drafts"
        subtitle="Select annotated images with saved drafts to submit together for Admin QA review."
        (closed)="bulkSubmitModalOpen.set(false)"
      >
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="inline-flex items-center gap-2 text-xs font-semibold text-[var(--dn-text)] cursor-pointer select-none">
              <input
                type="checkbox"
                [checked]="allBulkDraftsSelected()"
                (change)="toggleSelectAllBulkDrafts()"
                [disabled]="bulkSubmitting()"
                class="h-4 w-4 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500"
              />
              Select all ({{ draftQueueItems().length }})
            </label>
            <span class="dn-chip !bg-indigo-500/10 !text-indigo-700 dark:!text-indigo-300 !border-indigo-500/20">
              {{ bulkSelectedIds().size }} selected
            </span>
          </div>

          <div class="max-h-72 space-y-2 overflow-y-auto pr-1">
            @for (qItem of draftQueueItems(); track qItem.id) {
              <label
                class="flex items-center gap-3 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-2.5 cursor-pointer hover:border-indigo-500/40"
              >
                <input
                  type="checkbox"
                  [checked]="bulkSelectedIds().has(qItem.id)"
                  (change)="toggleBulkDraftId(qItem.id)"
                  [disabled]="bulkSubmitting()"
                  class="h-4 w-4 shrink-0 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500"
                />
                <img
                  [src]="api.resolveAssetUrl(qItem.file_url)"
                  [alt]="qItem.file_name"
                  class="h-10 w-14 shrink-0 rounded-lg border border-[var(--dn-border)] bg-slate-950 object-cover"
                />
                <div class="min-w-0 flex-1">
                  <p class="truncate text-xs font-semibold text-[var(--dn-text)]">{{ qItem.file_name }}</p>
                  <p class="text-[11px] text-[var(--dn-text-muted)]">
                    {{ qItem.width }}×{{ qItem.height }} · {{ formatStatus(qItem.status) }}
                  </p>
                </div>
              </label>
            }
          </div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-[var(--dn-border)]">
            <button
              type="button"
              (click)="bulkSubmitModalOpen.set(false)"
              [disabled]="bulkSubmitting()"
              class="dn-btn dn-btn-secondary !text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              (click)="submitBulkDrafts()"
              [disabled]="bulkSelectedIds().size === 0 || bulkSubmitting()"
              class="dn-btn dn-btn-primary !text-xs !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
            >
              <mat-icon class="!text-[15px] !h-4 !w-4">send</mat-icon>
              @if (bulkSubmitting()) {
                Submitting {{ bulkSelectedIds().size }}...
              } @else {
                Submit selected ({{ bulkSelectedIds().size }})
              }
            </button>
          </div>
        </div>
      </dn-modal>

      <dn-item-timeline-modal
        [itemId]="timelineItemId()"
        (closed)="timelineItemId.set(null)"
        (itemUpdated)="loadWorkspace()"
        (itemDeleted)="onStudioItemDeleted()"
      />
    </div>
  `,
})
export class AnnotationStudioComponent implements OnInit {
  @ViewChild('canvasBox') private canvasBoxRef?: ElementRef<HTMLElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly annotationsService = inject(AnnotationsService);
  private readonly contributionsService = inject(ContributionsService);
  private readonly projectsService = inject(ProjectsService);
  private readonly projectAccess = inject(ProjectAccessService);
  protected readonly api = inject(ApiClientService);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly Math = Math;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly workspace = signal<DataItemWorkspace | null>(null);
  protected readonly queueItems = signal<DataItem[]>([]);
  protected readonly activeMode = signal<AnnotationMode>('object_detection');
  protected readonly selectedClass = signal<ProjectClass | null>(null);
  protected readonly selectedAnnUid = signal<string | null>(null);
  protected readonly openLabelMenuUid = signal<string | null>(null);
  protected readonly openSideMenuUid = signal<string | null>(null);
  protected readonly workingAnnotations = signal<WorkingAnnotation[]>([]);
  protected readonly lastSavedSnapshot = signal('');
  protected readonly pointerPos = signal<Point2D>({ x: 0, y: 0 });
  protected readonly canvasPointerActive = signal(false);
  protected readonly bannerMessage = signal('');
  protected readonly bannerTone = signal<'info' | 'success' | 'error'>('info');
  protected readonly loadError = signal('');
  protected readonly pendingAction = signal<'draft' | 'submit' | 'approve' | null>(null);
  protected readonly returnTo = signal<string | null>(null);
  protected readonly returnProjectId = signal<string | null>(null);
  protected readonly returnAnnotatorId = signal<string | null>(null);
  protected readonly studioBatchId = signal<string | null>(null);
  protected readonly bulkSubmitModalOpen = signal(false);
  protected readonly bulkSubmitting = signal(false);
  protected readonly bulkSelectedIds = signal<Set<string>>(new Set());
  protected readonly timelineItemId = signal<string | null>(null);
  protected readonly guideExpanded = signal(false);
  protected readonly studioPreviewImage = signal<{ image: ProjectReferenceImage; label: string } | null>(null);
  private itemId = '';
  private loadedQueueProjectId = '';

  private readonly dragStart = signal<Point2D | null>(null);
  private readonly dragCurrent = signal<Point2D | null>(null);
  private activeEdit: ActiveEditSession | null = null;

  protected readonly draftPolygon = signal<Point2D[]>([]);
  protected readonly draftKeypoints = signal<Keypoint2D[]>([]);

  protected readonly polygonCloseHot = computed(
    () =>
      this.activeMode() === 'image_segmentation' &&
      this.draftPolygon().length >= 3 &&
      this.canvasPointerActive() &&
      this.isNearFirstPolygonPoint(this.pointerPos()),
  );

  protected readonly selectedAnnotation = computed(
    () => this.workingAnnotations().find((a) => a.uid === this.selectedAnnUid()) ?? null,
  );

  protected readonly editingCollaboratorAnnotations = computed(() => {
    const ws = this.workspace();
    const curUser = this.auth.currentUser();
    return Boolean(
      ws &&
        curUser &&
        this.auth.isAdmin() &&
        ws.data_item.annotated_by_id &&
        ws.data_item.annotated_by_id !== curUser.id &&
        ws.data_item.annotated_by_name,
    );
  });

  protected readonly hasGuideContent = computed(() => {
    const ws = this.workspace();
    const sc = this.selectedClass();
    return Boolean(
      ws?.project_guidelines?.trim() ||
        (ws?.guideline_images?.length ?? 0) > 0 ||
        sc?.description?.trim() ||
        (sc?.reference_images?.length ?? 0) > 0,
    );
  });

  protected readonly hasUnsavedChanges = computed(() => {
    const ws = this.workspace();
    if (!ws || this.loading() || this.loadError()) return false;
    if (this.draftPolygon().length >= 3 || this.draftKeypoints().length > 0) return true;
    return this.serializeSnapshot(this.workingAnnotations()) !== this.lastSavedSnapshot();
  });

  protected readonly currentQueueIndex = computed(() => {
    const id = this.workspace()?.data_item.id;
    if (!id) return -1;
    return this.queueItems().findIndex((item) => item.id === id);
  });

  protected readonly prevItem = computed<DataItem | null>(() => {
    const idx = this.currentQueueIndex();
    return idx > 0 ? this.queueItems()[idx - 1] : null;
  });

  protected readonly draftQueueItems = computed(() =>
    this.queueItems().filter((item) => item.status === 'in_annotation' || item.status === 'changes_requested'),
  );

  protected readonly allBulkDraftsSelected = computed(() => {
    const drafts = this.draftQueueItems();
    const sel = this.bulkSelectedIds();
    return drafts.length > 0 && drafts.every((d) => sel.has(d.id));
  });

  protected readonly nextItem = computed<DataItem | null>(() => {
    const idx = this.currentQueueIndex();
    const list = this.queueItems();
    return idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  });

  protected readonly dragPreviewBox = computed(() => {
    const start = this.dragStart();
    const cur = this.dragCurrent();
    if (!start || !cur) {
      return null;
    }
    return {
      x: Math.min(start.x, cur.x),
      y: Math.min(start.y, cur.y),
      width: Math.abs(cur.x - start.x),
      height: Math.abs(cur.y - start.y),
    };
  });

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((qp) => {
      this.returnTo.set(qp.get('returnTo'));
      this.returnProjectId.set(qp.get('projectId'));
      this.returnAnnotatorId.set(qp.get('annotatorId'));
      this.studioBatchId.set(qp.get('batchId'));
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const nextId = params.get('itemId') ?? '';
      if (!nextId || nextId === this.itemId) return;
      this.itemId = nextId;
      this.resetLocalStudioState();
      this.loadWorkspace();
    });
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    if (event.key === 'Escape') {
      this.selectedAnnUid.set(null);
      this.openLabelMenuUid.set(null);
      this.openSideMenuUid.set(null);
      this.draftPolygon.set([]);
      this.draftKeypoints.set([]);
      this.dragStart.set(null);
      this.dragCurrent.set(null);
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && this.selectedAnnUid()) {
      this.removeAnnotation(this.selectedAnnUid()!);
    }
  }

  protected loadWorkspace(): void {
    if (!this.itemId) {
      this.loadError.set('Missing data item id.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.loadError.set('');
    this.annotationsService.getWorkspace(this.itemId).subscribe({
      next: (ws) => {
        this.workspace.set(ws);
        this.activeMode.set(ws.annotation_type);
        if (ws.classes.length > 0) {
          this.selectedClass.set(ws.classes[0]);
        }
        const mapped: WorkingAnnotation[] = ws.annotations.map((a) => ({
          uid: a.id,
          class_id: a.class_id,
          class_name: a.class_name,
          class_color: a.class_color,
          mode: a.mode,
          geometry: a.geometry,
          notes: a.notes,
        }));
        this.workingAnnotations.set(mapped);
        this.lastSavedSnapshot.set(this.serializeSnapshot(mapped));
        this.loading.set(false);
        this.loadProjectQueue(ws.data_item);
      },
      error: (err) => {
        this.loading.set(false);
        const apiErr = extractApiError(err);
        if (apiErr.code === 'PROJECT_CODE_REQUIRED' && apiErr.details?.project_id) {
          this.projectAccess.lockProject(apiErr.details.project_id);
          this.projectAccess.requestUnlock(
            apiErr.details.project_id,
            apiErr.details.project_name || 'Project',
            () => this.loadWorkspace(),
          );
          this.loadError.set('Enter the permanent 4-digit project access code to unlock this annotation studio.');
          return;
        }
        if (apiErr.code === 'BATCH_ACCEPTANCE_REQUIRED') {
          this.loadError.set('You must accept this assigned batch in the Annotation Studio Queue popup before annotating.');
          return;
        }
        this.loadError.set(apiErr.message || 'Could not load this data item for annotation.');
      },
    });
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
    }
  }

  protected async goToPreviousImage(): Promise<void> {
    const prev = this.prevItem();
    if (!prev || this.saving()) return;
    const savedOk = await this.ensureDraftSaved();
    if (!savedOk) return;
    void this.router.navigate(['/annotations', prev.id], this.studioNavExtras());
  }

  protected async goToNextImage(): Promise<void> {
    const next = this.nextItem();
    if (!next || this.saving()) return;
    const savedOk = await this.ensureDraftSaved();
    if (!savedOk) return;
    void this.router.navigate(['/annotations', next.id], this.studioNavExtras());
  }

  protected async goBackToQueue(): Promise<void> {
    if (this.saving()) return;
    const savedOk = await this.ensureDraftSaved();
    if (!savedOk) return;
    const projectId = this.workspace()?.data_item?.project_id;
    const qp: Record<string, string> = {};
    if (projectId) qp['projectId'] = projectId;
    if (this.studioBatchId()) qp['batchId'] = this.studioBatchId()!;
    void this.router.navigate(['/annotations'], Object.keys(qp).length > 0 ? { queryParams: qp } : undefined);
  }

  private studioNavExtras(): { queryParams: Record<string, string> } | undefined {
    const qp: Record<string, string> = {};
    if (this.studioBatchId()) qp['batchId'] = this.studioBatchId()!;
    if (this.returnTo()) qp['returnTo'] = this.returnTo()!;
    if (this.returnProjectId()) qp['projectId'] = this.returnProjectId()!;
    if (this.returnAnnotatorId()) qp['annotatorId'] = this.returnAnnotatorId()!;
    return Object.keys(qp).length > 0 ? { queryParams: qp } : undefined;
  }

  async ensureDraftSaved(): Promise<boolean> {
    if (this.draftPolygon().length >= 3) {
      this.finishPolygon();
    }
    if (this.draftKeypoints().length > 0) {
      this.finishKeypoints();
    }

    const ws = this.workspace();
    if (!ws || this.loading() || this.loadError()) {
      return true;
    }
    if (ws.data_item.status === 'pending_annotation_review' || ws.data_item.status === 'approved_for_dataset') {
      return true;
    }

    const currentSnapshot = this.serializeSnapshot(this.workingAnnotations());
    if (currentSnapshot === this.lastSavedSnapshot()) {
      return true;
    }

    const payload: SaveAnnotationInput[] = this.workingAnnotations().map((a) => ({
      class_id: a.class_id,
      mode: a.mode,
      geometry: a.geometry,
      notes: a.notes,
    }));

    this.saving.set(true);
    this.pendingAction.set('draft');
    try {
      const updated = await firstValueFrom(
        this.annotationsService.saveAnnotations(ws.data_item.id, false, payload),
      );
      this.saving.set(false);
      this.pendingAction.set(null);
      this.workspace.set(updated);
      const mapped: WorkingAnnotation[] = updated.annotations.map((a) => ({
        uid: a.id,
        class_id: a.class_id,
        class_name: a.class_name,
        class_color: a.class_color,
        mode: a.mode,
        geometry: a.geometry,
        notes: a.notes,
      }));
      this.workingAnnotations.set(mapped);
      this.lastSavedSnapshot.set(this.serializeSnapshot(mapped));
      this.queueItems.update((list) =>
        list.map((x) => (x.id === updated.data_item.id ? updated.data_item : x)),
      );
      this.toast.success('Draft auto-saved.');
      return true;
    } catch (err) {
      this.saving.set(false);
      this.pendingAction.set(null);
      const apiErr = extractApiError(err);
      if (apiErr.code === 'PROJECT_CODE_REQUIRED' && apiErr.details?.project_id) {
        this.projectAccess.lockProject(apiErr.details.project_id);
        this.projectAccess.requestUnlock(
          apiErr.details.project_id,
          apiErr.details.project_name || 'Project',
          () => void this.ensureDraftSaved(),
        );
        return false;
      }
      this.bannerTone.set('error');
      this.bannerMessage.set(apiErr.message || 'Could not save current draft before switching images.');
      this.toast.error('Failed to auto-save draft.');
      return false;
    }
  }

  private serializeSnapshot(list: WorkingAnnotation[]): string {
    return JSON.stringify(
      list.map((a) => ({
        class_id: a.class_id,
        mode: a.mode,
        geometry: a.geometry,
        notes: a.notes || '',
      })),
    );
  }

  private resetLocalStudioState(): void {
    this.lastSavedSnapshot.set('');
    this.selectedAnnUid.set(null);
    this.openLabelMenuUid.set(null);
    this.openSideMenuUid.set(null);
    this.draftPolygon.set([]);
    this.draftKeypoints.set([]);
    this.dragStart.set(null);
    this.dragCurrent.set(null);
    this.activeEdit = null;
    this.bannerMessage.set('');
  }

  private loadProjectQueue(currentItem: DataItem): void {
    const projectId = currentItem.project_id;
    if (!projectId) return;
    const batchId = this.studioBatchId();
    const cacheKey = `${projectId}:${batchId || 'all'}`;
    if (this.loadedQueueProjectId === cacheKey && this.queueItems().some((x) => x.id === currentItem.id)) {
      return;
    }
    this.contributionsService
      .listProjectData(projectId, 'unannotated,in_annotation,changes_requested')
      .subscribe({
        next: (list) => {
          this.loadedQueueProjectId = cacheKey;
          const scoped = batchId
            ? list.filter((x) =>
                batchId === '__unbatched__' ? !x.assignment_batch_id : x.assignment_batch_id === batchId,
              )
            : list;
          const hasCurrent = scoped.some((x) => x.id === currentItem.id);
          this.queueItems.set(hasCurrent ? scoped : [currentItem, ...scoped]);
        },
        error: () => {
          if (this.queueItems().length === 0) {
            this.queueItems.set([currentItem]);
          }
        },
      });
  }

  protected onStudioItemDeleted(): void {
    const next = this.nextItem() ?? this.prevItem();
    const projectId = this.workspace()?.data_item.project_id;
    if (next) {
      this.queueItems.update((list) => list.filter((x) => x.id !== this.itemId));
      void this.router.navigate(['/annotations', next.id]);
      return;
    }
    void this.router.navigate(['/annotations'], projectId ? { queryParams: { projectId } } : undefined);
  }

  protected selectClass(cls: ProjectClass): void {
    this.selectedClass.set(cls);
  }

  protected selectAnnotationForEdit(uid: string): void {
    this.selectedAnnUid.set(uid);
  }

  protected toggleLabelMenu(uid: string): void {
    this.openSideMenuUid.set(null);
    this.selectedAnnUid.set(uid);
    this.openLabelMenuUid.update((cur) => (cur === uid ? null : uid));
  }

  protected toggleSideLabelMenu(uid: string): void {
    this.openLabelMenuUid.set(null);
    this.selectedAnnUid.set(uid);
    this.openSideMenuUid.update((cur) => (cur === uid ? null : uid));
  }

  protected changeAnnotationClass(uid: string, classId: string): void {
    const cls = this.workspace()?.classes.find((c) => c.id === classId);
    if (!cls) return;
    this.workingAnnotations.update((list) =>
      list.map((a) =>
        a.uid === uid
          ? { ...a, class_id: cls.id, class_name: cls.name, class_color: cls.color }
          : a,
      ),
    );
    this.openLabelMenuUid.set(null);
    this.openSideMenuUid.set(null);
  }

  protected labelAnchor(ann: WorkingAnnotation): { x: number; y: number; inside: boolean } | null {
    if (ann.geometry.bbox) {
      const b = ann.geometry.bbox;
      return { x: b.x, y: b.y, inside: b.y < 0.06 };
    }
    if (ann.geometry.polygon && ann.geometry.polygon.length > 0) {
      const pt = ann.geometry.polygon[0];
      return { x: pt.x, y: pt.y, inside: pt.y < 0.06 };
    }
    if (ann.geometry.keypoints && ann.geometry.keypoints.length > 0) {
      const pt = ann.geometry.keypoints[0];
      return { x: pt.x, y: pt.y, inside: pt.y < 0.06 };
    }
    return null;
  }

  protected onModeSwitch(mode: AnnotationMode): void {
    if (!this.auth.isAdmin()) {
      this.toast.error('Only project admins can change the annotation mode.');
      return;
    }
    this.activeMode.set(mode);
    this.dragStart.set(null);
    this.dragCurrent.set(null);
    this.draftPolygon.set([]);
    this.draftKeypoints.set([]);

    const ws = this.workspace();
    if (ws && ws.annotation_type !== mode) {
      this.projectsService.updateAnnotationType(ws.data_item.project_id, mode).subscribe({
        next: (updated) => {
          this.workspace.update((cur) => (cur ? { ...cur, annotation_type: updated.annotation_type } : cur));
          this.toast.success(`Project annotation mode set to ${this.formatMode(updated.annotation_type)}.`);
        },
        error: () => undefined,
      });
    }
  }

  protected onCanvasPointerDown(event: PointerEvent): void {
    if (this.openLabelMenuUid() || this.openSideMenuUid()) {
      this.openLabelMenuUid.set(null);
      this.openSideMenuUid.set(null);
      return;
    }
    if (this.selectedAnnUid()) {
      this.selectedAnnUid.set(null);
    }

    const cls = this.selectedClass();
    if (!cls) {
      this.bannerTone.set('error');
      this.bannerMessage.set('Select a project class before annotating.');
      return;
    }

    const pt = this.extractNormalizedPoint(event);
    this.pointerPos.set(pt);
    this.canvasPointerActive.set(true);
    const mode = this.activeMode();

    if (mode === 'object_detection') {
      this.dragStart.set(pt);
      this.dragCurrent.set(pt);
    } else if (mode === 'image_segmentation') {
      if (this.draftPolygon().length >= 3 && this.isNearFirstPolygonPoint(pt)) {
        this.finishPolygon();
        return;
      }
      this.draftPolygon.update((pts) => [...pts, pt]);
    } else if (mode === 'keypoint_detection') {
      this.draftKeypoints.update((kps) => [...kps, { x: pt.x, y: pt.y, label: `pt_${kps.length + 1}` }]);
    }
  }

  protected onCanvasPointerMove(event: PointerEvent): void {
    const pt = this.extractNormalizedPoint(event);
    this.pointerPos.set(pt);
    this.canvasPointerActive.set(true);

    if (this.activeEdit) {
      this.applyActiveEdit(pt);
      return;
    }
    if (this.dragStart()) {
      this.dragCurrent.set(pt);
    }
  }

  protected onCanvasPointerLeave(): void {
    this.canvasPointerActive.set(false);
  }

  protected onCanvasPointerUp(event: PointerEvent): void {
    if (this.activeEdit) {
      this.activeEdit = null;
      return;
    }

    if (this.activeMode() !== 'object_detection' || !this.dragStart()) {
      return;
    }

    const end = this.extractNormalizedPoint(event);
    const start = this.dragStart()!;
    this.dragStart.set(null);
    this.dragCurrent.set(null);

    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);

    if (width < 0.01 || height < 0.01) {
      return;
    }

    const cls = this.selectedClass();
    if (!cls) return;

    const uid = crypto.randomUUID();
    this.workingAnnotations.update((list) => [
      ...list,
      {
        uid,
        class_id: cls.id,
        class_name: cls.name,
        class_color: cls.color,
        mode: 'object_detection',
        geometry: {
          bbox: {
            x: round4(x),
            y: round4(y),
            width: round4(width),
            height: round4(height),
          },
        },
      },
    ]);
    this.selectedAnnUid.set(uid);
  }

  protected onStartMoveBox(event: PointerEvent, ann: WorkingAnnotation): void {
    if (!ann.geometry.bbox) return;
    event.stopPropagation();
    this.openLabelMenuUid.set(null);
    this.openSideMenuUid.set(null);
    this.selectedAnnUid.set(ann.uid);
    this.activeEdit = {
      kind: 'move-box',
      uid: ann.uid,
      startPointer: this.extractNormalizedPoint(event),
      originBBox: { ...ann.geometry.bbox },
    };
  }

  protected onStartResizeBox(event: PointerEvent, ann: WorkingAnnotation, handle: ResizeHandle): void {
    if (!ann.geometry.bbox) return;
    event.stopPropagation();
    this.selectedAnnUid.set(ann.uid);
    this.activeEdit = {
      kind: 'resize-box',
      uid: ann.uid,
      handle,
      originBBox: { ...ann.geometry.bbox },
    };
  }

  protected onStartMovePolygon(event: PointerEvent, ann: WorkingAnnotation): void {
    if (!ann.geometry.polygon) return;
    event.stopPropagation();
    this.openLabelMenuUid.set(null);
    this.openSideMenuUid.set(null);
    this.selectedAnnUid.set(ann.uid);
    this.activeEdit = {
      kind: 'move-polygon',
      uid: ann.uid,
      startPointer: this.extractNormalizedPoint(event),
      originPolygon: ann.geometry.polygon.map((p) => ({ ...p })),
    };
  }

  protected onStartMoveVertex(event: PointerEvent, ann: WorkingAnnotation, vertexIndex: number): void {
    if (!ann.geometry.polygon) return;
    event.stopPropagation();
    this.selectedAnnUid.set(ann.uid);
    this.activeEdit = {
      kind: 'move-vertex',
      uid: ann.uid,
      vertexIndex,
    };
  }

  protected onInsertPolygonVertex(event: PointerEvent, ann: WorkingAnnotation, insertAt: number, pt: Point2D): void {
    if (!ann.geometry.polygon) return;
    event.stopPropagation();
    const updated = [...ann.geometry.polygon];
    updated.splice(insertAt, 0, { x: round4(pt.x), y: round4(pt.y) });
    this.replaceAnnotationGeometry(ann.uid, { ...ann.geometry, polygon: updated });
    this.activeEdit = {
      kind: 'move-vertex',
      uid: ann.uid,
      vertexIndex: insertAt,
    };
  }

  protected onRemovePolygonVertex(event: MouseEvent, ann: WorkingAnnotation, vertexIndex: number): void {
    if (!ann.geometry.polygon) return;
    event.stopPropagation();
    if (ann.geometry.polygon.length <= 3) {
      this.toast.info('A segmentation polygon needs at least 3 vertices.');
      return;
    }
    const updated = ann.geometry.polygon.filter((_, idx) => idx !== vertexIndex);
    this.replaceAnnotationGeometry(ann.uid, { ...ann.geometry, polygon: updated });
  }

  protected onStartMoveKeypoint(event: PointerEvent, ann: WorkingAnnotation, kpIndex: number): void {
    if (!ann.geometry.keypoints) return;
    event.stopPropagation();
    this.openLabelMenuUid.set(null);
    this.openSideMenuUid.set(null);
    this.selectedAnnUid.set(ann.uid);
    this.activeEdit = {
      kind: 'move-keypoint',
      uid: ann.uid,
      kpIndex,
    };
  }

  protected onCanvasDoubleClick(): void {
    if (this.activeMode() === 'image_segmentation' && this.draftPolygon().length >= 3) {
      this.finishPolygon();
    }
  }

  protected finishPolygon(): void {
    const pts = this.draftPolygon();
    const cls = this.selectedClass();
    if (!cls || pts.length < 3) return;

    const uid = crypto.randomUUID();
    this.workingAnnotations.update((list) => [
      ...list,
      {
        uid,
        class_id: cls.id,
        class_name: cls.name,
        class_color: cls.color,
        mode: 'image_segmentation',
        geometry: {
          polygon: pts.map((p) => ({ x: round4(p.x), y: round4(p.y) })),
        },
      },
    ]);
    this.draftPolygon.set([]);
    this.selectedAnnUid.set(uid);
  }

  protected finishKeypoints(): void {
    const kps = this.draftKeypoints();
    const cls = this.selectedClass();
    if (!cls || kps.length === 0) return;

    const uid = crypto.randomUUID();
    this.workingAnnotations.update((list) => [
      ...list,
      {
        uid,
        class_id: cls.id,
        class_name: cls.name,
        class_color: cls.color,
        mode: 'keypoint_detection',
        geometry: {
          keypoints: kps.map((k) => ({ x: round4(k.x), y: round4(k.y), label: k.label })),
        },
      },
    ]);
    this.draftKeypoints.set([]);
    this.selectedAnnUid.set(uid);
  }

  protected addClassificationLabel(): void {
    const cls = this.selectedClass();
    if (!cls) return;
    if (this.workingAnnotations().some((a) => a.mode === 'image_classification' && a.class_id === cls.id)) {
      return;
    }
    const uid = crypto.randomUUID();
    this.workingAnnotations.update((list) => [
      ...list,
      {
        uid,
        class_id: cls.id,
        class_name: cls.name,
        class_color: cls.color,
        mode: 'image_classification',
        geometry: { classification: true },
      },
    ]);
    this.selectedAnnUid.set(uid);
  }

  protected updateSelectedClass(classId: string): void {
    const uid = this.selectedAnnUid();
    const cls = this.workspace()?.classes.find((c) => c.id === classId);
    if (!uid || !cls) return;

    this.workingAnnotations.update((list) =>
      list.map((a) =>
        a.uid === uid
          ? { ...a, class_id: cls.id, class_name: cls.name, class_color: cls.color }
          : a,
      ),
    );
  }

  protected updateSelectedNotes(notes: string): void {
    const uid = this.selectedAnnUid();
    if (!uid) return;
    this.workingAnnotations.update((list) =>
      list.map((a) => (a.uid === uid ? { ...a, notes } : a)),
    );
  }

  protected updateSelectedBBoxField(field: keyof BBox, value: number): void {
    const sel = this.selectedAnnotation();
    if (!sel || !sel.geometry.bbox || Number.isNaN(Number(value))) return;
    const b = { ...sel.geometry.bbox };
    const num = Number(value);
    if (field === 'x') b.x = clamp01(Math.min(num, 1 - b.width));
    if (field === 'y') b.y = clamp01(Math.min(num, 1 - b.height));
    if (field === 'width') b.width = Math.max(0.01, Math.min(num, 1 - b.x));
    if (field === 'height') b.height = Math.max(0.01, Math.min(num, 1 - b.y));
    this.replaceAnnotationGeometry(sel.uid, {
      bbox: { x: round4(b.x), y: round4(b.y), width: round4(b.width), height: round4(b.height) },
    });
  }

  protected removeAnnotation(uid: string): void {
    this.workingAnnotations.update((list) => list.filter((a) => a.uid !== uid));
    if (this.selectedAnnUid() === uid) {
      this.selectedAnnUid.set(null);
    }
  }

  protected backToReviewQueue(): void {
    const queryParams: Record<string, string> = {};
    if (this.returnProjectId()) queryParams['projectId'] = this.returnProjectId()!;
    if (this.returnAnnotatorId()) queryParams['annotatorId'] = this.returnAnnotatorId()!;
    if (this.studioBatchId()) queryParams['batchId'] = this.studioBatchId()!;
    void this.router.navigate(['/reviews'], Object.keys(queryParams).length > 0 ? { queryParams } : undefined);
  }

  protected save(submit: boolean, approve = false): void {
    if (this.saving()) return;
    if (this.draftPolygon().length >= 3) {
      this.finishPolygon();
    }
    if (this.draftKeypoints().length > 0) {
      this.finishKeypoints();
    }

    const ws = this.workspace();
    if (!ws) return;

    const payload: SaveAnnotationInput[] = this.workingAnnotations().map((a) => ({
      class_id: a.class_id,
      mode: a.mode,
      geometry: a.geometry,
      notes: a.notes,
    }));

    this.saving.set(true);
    this.pendingAction.set(approve ? 'approve' : submit ? 'submit' : 'draft');
    this.bannerMessage.set('');
    this.annotationsService.saveAnnotations(ws.data_item.id, submit, payload, approve).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.pendingAction.set(null);
        this.workspace.set(updated);
        const mapped: WorkingAnnotation[] = updated.annotations.map((a) => ({
          uid: a.id,
          class_id: a.class_id,
          class_name: a.class_name,
          class_color: a.class_color,
          mode: a.mode,
          geometry: a.geometry,
          notes: a.notes,
        }));
        this.workingAnnotations.set(mapped);
        this.lastSavedSnapshot.set(this.serializeSnapshot(mapped));
        if (approve) {
          this.queueItems.update((list) => list.filter((x) => x.id !== updated.data_item.id));
          this.bannerTone.set('success');
          this.bannerMessage.set('Annotations saved and approved for dataset.');
          this.toast.success('Annotations saved and approved.');
          if (this.returnTo() === 'reviews') {
            setTimeout(() => this.backToReviewQueue(), 500);
          }
        } else if (submit) {
          const upcoming = this.nextItem() ?? this.prevItem();
          const projectId = updated.data_item.project_id;
          this.queueItems.update((list) => list.filter((x) => x.id !== updated.data_item.id));
          this.bannerTone.set('success');
          this.bannerMessage.set('Annotations submitted for admin QA review.');
          this.toast.success('Annotations submitted for review.');
          setTimeout(() => {
            if (this.returnTo() === 'reviews') {
              this.backToReviewQueue();
            } else if (upcoming) {
              void this.router.navigate(['/annotations', upcoming.id], this.studioNavExtras());
            } else {
              const qp: Record<string, string> = {};
              if (projectId) qp['projectId'] = projectId;
              if (this.studioBatchId()) qp['batchId'] = this.studioBatchId()!;
              void this.router.navigate(['/annotations'], Object.keys(qp).length > 0 ? { queryParams: qp } : undefined);
            }
          }, 500);
        } else {
          this.queueItems.update((list) =>
            list.map((x) => (x.id === updated.data_item.id ? updated.data_item : x)),
          );
          this.bannerTone.set('success');
          this.bannerMessage.set('Draft annotations saved.');
          this.toast.success('Draft saved.');
        }
      },
      error: (err) => {
        this.saving.set(false);
        this.pendingAction.set(null);
        const apiErr = extractApiError(err);
        if (apiErr.code === 'PROJECT_CODE_REQUIRED' && apiErr.details?.project_id) {
          this.projectAccess.lockProject(apiErr.details.project_id);
          this.projectAccess.requestUnlock(
            apiErr.details.project_id,
            apiErr.details.project_name || 'Project',
            () => this.save(submit, approve),
          );
          return;
        }
        this.bannerTone.set('error');
        this.bannerMessage.set(apiErr.message || 'Failed to save annotations.');
        this.toast.error('Could not save annotations.');
      },
    });
  }

  protected boxHandles(b: BBox): Array<{ handle: ResizeHandle; x: number; y: number; cursor: string }> {
    const mx = b.x + b.width / 2;
    const my = b.y + b.height / 2;
    const rx = b.x + b.width;
    const by = b.y + b.height;
    return [
      { handle: 'nw', x: b.x, y: b.y, cursor: 'nwse-resize' },
      { handle: 'n', x: mx, y: b.y, cursor: 'ns-resize' },
      { handle: 'ne', x: rx, y: b.y, cursor: 'nesw-resize' },
      { handle: 'e', x: rx, y: my, cursor: 'ew-resize' },
      { handle: 'se', x: rx, y: by, cursor: 'nwse-resize' },
      { handle: 's', x: mx, y: by, cursor: 'ns-resize' },
      { handle: 'sw', x: b.x, y: by, cursor: 'nesw-resize' },
      { handle: 'w', x: b.x, y: my, cursor: 'ew-resize' },
    ];
  }

  protected polygonMidpoints(pts: Point2D[]): Array<{ insertAt: number; x: number; y: number }> {
    if (pts.length < 3) return [];
    const mids: Array<{ insertAt: number; x: number; y: number }> = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      mids.push({
        insertAt: i + 1,
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      });
    }
    return mids;
  }

  protected formatStatus(status: string): string {
    return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected statusTone(status: string): 'warning' | 'danger' | 'info' | 'success' | 'neutral' {
    switch (status) {
      case 'approved_for_dataset':
        return 'success';
      case 'pending_annotation_review':
      case 'pending_data_review':
        return 'warning';
      case 'changes_requested':
      case 'rejected':
        return 'danger';
      case 'in_annotation':
      case 'unannotated':
        return 'info';
      default:
        return 'neutral';
    }
  }

  protected toSvgPoints(points: Point2D[]): string {
    return points.map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`).join(' ');
  }

  protected draftPolygonEndPoint(): Point2D {
    const pts = this.draftPolygon();
    return this.polygonCloseHot() && pts.length > 0 ? pts[0] : this.pointerPos();
  }

  protected draftPolygonPreviewPoints(): Point2D[] {
    const pts = this.draftPolygon();
    if (!this.canvasPointerActive() || this.polygonCloseHot()) return pts;
    return [...pts, this.pointerPos()];
  }

  private isNearFirstPolygonPoint(pt: Point2D): boolean {
    const pts = this.draftPolygon();
    if (pts.length < 3) return false;
    const first = pts[0];
    const rect = this.canvasBoxRef?.nativeElement.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      const dxPx = (pt.x - first.x) * rect.width;
      const dyPx = (pt.y - first.y) * rect.height;
      return Math.hypot(dxPx, dyPx) <= 18;
    }
    return Math.hypot(pt.x - first.x, pt.y - first.y) <= 0.025;
  }

  protected formatMode(mode: string): string {
    return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected formatGeometrySummary(ann: WorkingAnnotation): string {
    if (ann.geometry.bbox) {
      const b = ann.geometry.bbox;
      return `bbox [x:${b.x.toFixed(3)}, y:${b.y.toFixed(3)}, w:${b.width.toFixed(3)}, h:${b.height.toFixed(3)}]`;
    }
    if (ann.geometry.polygon) {
      return `polygon (${ann.geometry.polygon.length} vertices)`;
    }
    if (ann.geometry.keypoints) {
      return `keypoints (${ann.geometry.keypoints.length} points)`;
    }
    return 'image classification';
  }

  private applyActiveEdit(pt: Point2D): void {
    const edit = this.activeEdit;
    if (!edit) return;

    if (edit.kind === 'move-box') {
      const dx = pt.x - edit.startPointer.x;
      const dy = pt.y - edit.startPointer.y;
      const x = clampRange(edit.originBBox.x + dx, 0, 1 - edit.originBBox.width);
      const y = clampRange(edit.originBBox.y + dy, 0, 1 - edit.originBBox.height);
      this.replaceAnnotationGeometry(edit.uid, {
        bbox: {
          x: round4(x),
          y: round4(y),
          width: round4(edit.originBBox.width),
          height: round4(edit.originBBox.height),
        },
      });
      return;
    }

    if (edit.kind === 'resize-box') {
      let left = edit.originBBox.x;
      let top = edit.originBBox.y;
      let right = edit.originBBox.x + edit.originBBox.width;
      let bottom = edit.originBBox.y + edit.originBBox.height;
      const minSize = 0.01;

      if (edit.handle.includes('w')) left = Math.min(pt.x, right - minSize);
      if (edit.handle.includes('e')) right = Math.max(pt.x, left + minSize);
      if (edit.handle.includes('n')) top = Math.min(pt.y, bottom - minSize);
      if (edit.handle.includes('s')) bottom = Math.max(pt.y, top + minSize);

      left = clamp01(left);
      top = clamp01(top);
      right = clampRange(right, left + minSize, 1);
      bottom = clampRange(bottom, top + minSize, 1);

      this.replaceAnnotationGeometry(edit.uid, {
        bbox: {
          x: round4(left),
          y: round4(top),
          width: round4(right - left),
          height: round4(bottom - top),
        },
      });
      return;
    }

    if (edit.kind === 'move-polygon') {
      let dx = pt.x - edit.startPointer.x;
      let dy = pt.y - edit.startPointer.y;
      const minX = Math.min(...edit.originPolygon.map((p) => p.x));
      const maxX = Math.max(...edit.originPolygon.map((p) => p.x));
      const minY = Math.min(...edit.originPolygon.map((p) => p.y));
      const maxY = Math.max(...edit.originPolygon.map((p) => p.y));
      dx = clampRange(dx, -minX, 1 - maxX);
      dy = clampRange(dy, -minY, 1 - maxY);

      this.replaceAnnotationGeometry(edit.uid, {
        polygon: edit.originPolygon.map((p) => ({
          x: round4(p.x + dx),
          y: round4(p.y + dy),
        })),
      });
      return;
    }

    if (edit.kind === 'move-vertex') {
      const target = this.workingAnnotations().find((a) => a.uid === edit.uid);
      if (!target?.geometry.polygon) return;
      const updated = target.geometry.polygon.map((p, idx) =>
        idx === edit.vertexIndex ? { x: round4(pt.x), y: round4(pt.y) } : p,
      );
      this.replaceAnnotationGeometry(edit.uid, { polygon: updated });
      return;
    }

    if (edit.kind === 'move-keypoint') {
      const target = this.workingAnnotations().find((a) => a.uid === edit.uid);
      if (!target?.geometry.keypoints) return;
      const updated = target.geometry.keypoints.map((k, idx) =>
        idx === edit.kpIndex ? { ...k, x: round4(pt.x), y: round4(pt.y) } : k,
      );
      this.replaceAnnotationGeometry(edit.uid, { keypoints: updated });
    }
  }

  protected async openBulkSubmitModal(): Promise<void> {
    if (this.hasUnsavedChanges()) {
      const ok = await this.ensureDraftSaved();
      if (!ok) return;
    }
    const drafts = this.draftQueueItems();
    this.bulkSelectedIds.set(new Set(drafts.map((d) => d.id)));
    this.bulkSubmitModalOpen.set(true);
  }

  protected toggleBulkDraftId(itemId: string): void {
    this.bulkSelectedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  }

  protected toggleSelectAllBulkDrafts(): void {
    const drafts = this.draftQueueItems();
    if (this.allBulkDraftsSelected()) {
      this.bulkSelectedIds.set(new Set());
    } else {
      this.bulkSelectedIds.set(new Set(drafts.map((d) => d.id)));
    }
  }

  protected submitBulkDrafts(): void {
    if (this.bulkSubmitting()) return;
    const selected = this.bulkSelectedIds();
    const targetIds = this.draftQueueItems()
      .filter((d) => selected.has(d.id))
      .map((d) => d.id);
    if (targetIds.length === 0) return;

    this.bulkSubmitting.set(true);
    this.annotationsService.bulkSubmitAnnotations(targetIds).subscribe({
      next: (res) => {
        const submittedSet = new Set(targetIds);
        const remaining = this.queueItems().filter((x) => !submittedSet.has(x.id));
        this.queueItems.set(remaining);
        this.bulkSubmitting.set(false);
        this.bulkSubmitModalOpen.set(false);
        this.bulkSelectedIds.set(new Set());
        this.toast.success(`Submitted ${res.processed_count} annotated item(s) for QA review.`);

        const currentId = this.workspace()?.data_item.id;
        const projectId = this.workspace()?.data_item.project_id;
        if (currentId && submittedSet.has(currentId)) {
          if (remaining.length > 0) {
            void this.router.navigate(['/annotations', remaining[0].id]);
          } else {
            void this.router.navigate(['/annotations'], projectId ? { queryParams: { projectId } } : undefined);
          }
        }
      },
      error: (err) => {
        this.bulkSubmitting.set(false);
        const apiErr = extractApiError(err);
        this.toast.error(apiErr.message || 'Could not bulk submit selected drafts.');
      },
    });
  }

  private replaceAnnotationGeometry(uid: string, geometry: GeometryPayload): void {
    this.workingAnnotations.update((list) =>
      list.map((a) => (a.uid === uid ? { ...a, geometry } : a)),
    );
  }

  private extractNormalizedPoint(event: PointerEvent): Point2D {
    const el = this.canvasBoxRef?.nativeElement ?? (event.currentTarget as HTMLElement);
    const rect = el.getBoundingClientRect();
    const x = clamp01((event.clientX - rect.left) / (rect.width || 1));
    const y = clamp01((event.clientY - rect.top) / (rect.height || 1));
    return { x, y };
  }
}

function clamp01(val: number): number {
  return Math.min(1, Math.max(0, val));
}

function clampRange(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function round4(val: number): number {
  return Math.round(val * 10000) / 10000;
}

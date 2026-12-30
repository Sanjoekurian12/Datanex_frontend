import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom, map } from 'rxjs';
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
import { StatusTone } from '../../shared/models/dashboard.model';
import {
  AnnotationBatch,
  AnnotationMode,
  ClassRadar,
  DataItem,
  Project,
  ProjectAssignmentOverview,
  ProjectClass,
  ProjectHealth,
  ProjectMember,
  ProjectReferenceImage,
  UserSummary,
} from '../../shared/models/platform.model';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import {
  ScannedUploadEntry,
  inspectUploadBatch,
  toClientUploadMeta,
} from '../../shared/utils/image-gatekeeper';
import { ContributionsService } from '../contributions/contributions.service';
import { ProjectsService } from './projects.service';

type BannerTone = 'success' | 'danger' | 'info';
type ProjectSection = 'overview' | 'taxonomy' | 'upload' | 'access' | 'assignments' | 'data';

interface ProjectSectionLink {
  key: ProjectSection;
  label: string;
  icon: string;
  hint: string;
}

@Component({
  selector: 'dn-project-detail',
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
      <div class="mb-4">
        <a routerLink="/projects" class="dn-btn dn-btn-ghost !px-0 hover:!bg-transparent">
          <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">arrow_back</mat-icon>
          Back to projects
        </a>
      </div>

      @if (loading()) {
        <dn-loading-skeleton [count]="4" />
      } @else if (pageError()) {
        <div class="dn-card p-8">
          <div class="flex max-w-lg flex-col items-start gap-4">
            <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <mat-icon>error_outline</mat-icon>
            </div>
            <div>
              <h2 class="text-base font-semibold">Project could not be loaded</h2>
              <p class="dn-caption mt-1">{{ pageError() }}</p>
            </div>
            <button type="button" (click)="reload()" class="dn-btn dn-btn-primary">
              <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">refresh</mat-icon>
              Retry
            </button>
          </div>
        </div>
      } @else if (project(); as p) {
        <dn-page-header
          [eyebrow]="formatMode(p.annotation_type)"
          [title]="p.name"
          [subtitle]="p.description || 'No project description provided.'"
        >
          <dn-status-badge
            [label]="accessLabel(p.my_access_status)"
            [tone]="accessTone(p.my_access_status)"
          />
          <span class="dn-chip">
            <mat-icon class="!text-[14px] !h-3.5 !w-3.5">category</mat-icon>
            {{ p.classes.length }} {{ p.classes.length === 1 ? 'class' : 'classes' }}
          </span>
          @if (!isProjectAdmin() && p.my_access_status === 'approved' && projectAccess.isUnlocked(p.id)) {
            <span class="dn-chip !bg-emerald-500/10 !text-emerald-700 dark:!text-emerald-300 !border-emerald-500/20">
              <mat-icon class="!text-[14px] !h-3.5 !w-3.5">lock_open</mat-icon>
              Unlocked
            </span>
          }
          @if (isProjectAdmin()) {
            <button
              type="button"
              (click)="deleteProjectModalOpen.set(true)"
              class="dn-btn dn-btn-danger !px-3 !py-1.5 !text-xs"
            >
              <mat-icon class="!text-[16px] !h-4 !w-4">delete_outline</mat-icon>
              Delete project
            </button>
          }
        </dn-page-header>

        @if (bannerMessage()) {
          <div
            class="mb-5 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
            [class.border-emerald-500/30]="bannerTone() === 'success'"
            [class.bg-emerald-500/10]="bannerTone() === 'success'"
            [class.text-emerald-700]="bannerTone() === 'success'"
            [class.dark:text-emerald-300]="bannerTone() === 'success'"
            [class.border-rose-500/30]="bannerTone() === 'danger'"
            [class.bg-rose-500/10]="bannerTone() === 'danger'"
            [class.text-rose-700]="bannerTone() === 'danger'"
            [class.dark:text-rose-300]="bannerTone() === 'danger'"
            [class.border-indigo-500/30]="bannerTone() === 'info'"
            [class.bg-indigo-500/10]="bannerTone() === 'info'"
            [class.text-indigo-700]="bannerTone() === 'info'"
            [class.dark:text-indigo-300]="bannerTone() === 'info'"
            role="status"
          >
            <div class="flex items-start gap-2">
              <mat-icon class="!text-[18px] !h-[18px] !w-[18px] mt-0.5">
                {{ bannerTone() === 'success' ? 'check_circle' : bannerTone() === 'danger' ? 'error_outline' : 'info' }}
              </mat-icon>
              <span>{{ bannerMessage() }}</span>
            </div>
            <button type="button" (click)="clearBanner()" class="dn-icon-btn -mr-1 -mt-1 !h-7 !w-7" aria-label="Dismiss message">
              <mat-icon class="!text-[16px] !h-4 !w-4">close</mat-icon>
            </button>
          </div>
        }

        @if (p.my_access_status !== 'approved' && !auth.isAdmin()) {
          <dn-empty-state
            icon="lock"
            title="Collaborator access required"
            description="Request access to this project and wait for an administrator to approve you before uploading or annotating data."
            [actionLabel]="p.my_access_status === 'pending' ? '' : 'Request project access'"
            (actionClick)="requestAccess()"
          />
          @if (p.my_access_status === 'pending') {
            <p class="mt-4 text-center text-sm text-amber-700 dark:text-amber-300">Your access request is pending administrator review.</p>
          }
        } @else if (projectAccess.needsCodeUnlock(p)) {
          <section class="dn-card mx-auto max-w-lg p-8 text-center dn-slide-up">
            <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
              <mat-icon class="!text-[28px] !h-7 !w-7">vpn_key</mat-icon>
            </div>
            <h2 class="mt-4 text-lg font-semibold tracking-tight">Enter 4-Digit Project Access Code</h2>
            <p class="dn-caption mt-1.5">
              Enter the permanent 4-digit access code issued by your project administrator to unlock permitted screens and actions in <strong class="text-[var(--dn-text)]">{{ p.name }}</strong>.
            </p>
            <form (ngSubmit)="submitInlineAccessCode()" class="mt-6 space-y-4">
              @if (unlockError()) {
                <div class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300" role="alert">
                  {{ unlockError() }}
                </div>
              }
              <input
                type="text"
                inputmode="numeric"
                maxlength="4"
                name="inlineAccessCode"
                [(ngModel)]="inlineAccessCode"
                required
                autocomplete="off"
                placeholder="••••"
                class="dn-input mx-auto max-w-[220px] text-center font-mono text-2xl font-bold tracking-[0.55em]"
              />
              <div>
                <button type="submit" [disabled]="unlockingProject()" class="dn-btn dn-btn-primary px-6">
                  <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">lock_open</mat-icon>
                  {{ unlockingProject() ? 'Verifying...' : 'Unlock project' }}
                </button>
              </div>
            </form>
          </section>
        } @else {
          <nav class="dn-slide-up mb-6 flex gap-1.5 overflow-x-auto rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface)] p-1.5 shadow-[var(--dn-shadow-xs)]" aria-label="Project workspace sections">
            @for (link of sectionLinks(); track link.key) {
              <button
                type="button"
                (click)="setSection(link.key)"
                class="dn-btn shrink-0"
                [class.dn-btn-primary]="activeSection() === link.key"
                [class.dn-btn-ghost]="activeSection() !== link.key"
                [attr.aria-current]="activeSection() === link.key ? 'page' : null"
                [title]="link.hint"
              >
                <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">{{ link.icon }}</mat-icon>
                <span>{{ link.label }}</span>
                @if (sectionCount(link.key) > 0) {
                  <span class="dn-code !border-transparent !bg-black/10 !text-current dark:!bg-white/10">
                    {{ sectionCount(link.key) }}
                  </span>
                }
              </button>
            }
          </nav>

          @switch (activeSection()) {
            @case ('overview') {
              <section class="dn-slide-up space-y-5">
                <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div class="dn-card p-5 lg:col-span-8">
                    <div class="flex flex-wrap items-start justify-between gap-4">
                      <div class="min-w-0 flex-1">
                        <p class="dn-eyebrow">Workspace overview</p>
                        <h2 class="mt-2 text-lg font-semibold tracking-tight">Project command view</h2>
                        <p class="dn-caption mt-1.5 max-w-2xl text-sm">
                          {{ p.health?.summary || 'Manage label taxonomy, review annotation guidelines, ingest images, and track dataset readiness.' }}
                        </p>

                        <div class="mt-3 flex flex-wrap items-center gap-2.5">
                          @if (isProjectAdmin()) {
                            <label class="inline-flex max-w-full w-full sm:w-auto items-center gap-2 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-3 py-1.5 text-xs">
                              <span class="shrink-0 font-semibold text-[var(--dn-text-muted)]">Annotation mode:</span>
                              <select
                                [ngModel]="p.annotation_type"
                                (ngModelChange)="updateProjectAnnotationMode($event)"
                                [disabled]="updatingMode()"
                                class="min-w-0 flex-1 bg-transparent font-semibold text-[var(--dn-text)] focus:outline-none cursor-pointer"
                              >
                                <option value="object_detection">Object Detection</option>
                                <option value="image_segmentation">Image Segmentation</option>
                                <option value="keypoint_detection">Keypoint Detection</option>
                                <option value="image_classification">Image Classification</option>
                              </select>
                            </label>
                          } @else {
                            <span class="dn-chip !text-xs">
                              <mat-icon class="!text-[14px] !h-3.5 !w-3.5">lock</mat-icon>
                              Mode: {{ formatMode(p.annotation_type) }} (Admin controlled)
                            </span>
                          }
                        </div>
                      </div>

                      @if (p.health; as h) {
                        <div class="flex items-center gap-3 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-3.5 py-2.5">
                          <div class="relative flex h-12 w-12 shrink-0 items-center justify-center">
                            <svg viewBox="0 0 56 56" class="h-12 w-12 -rotate-90">
                              <circle
                                cx="28"
                                cy="28"
                                r="22"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="5"
                                class="text-slate-200/80 dark:text-slate-800"
                              />
                              <circle
                                cx="28"
                                cy="28"
                                r="22"
                                fill="none"
                                [attr.stroke]="healthRingColor(h)"
                                stroke-width="5"
                                stroke-linecap="round"
                                [attr.stroke-dasharray]="ringCircumference"
                                [attr.stroke-dashoffset]="ringDashOffset(h.readiness_score)"
                              />
                            </svg>
                            <span class="absolute font-mono text-[11px] font-bold">{{ h.readiness_score }}%</span>
                          </div>
                          <div>
                            <p class="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--dn-text-subtle)]">Readiness</p>
                            <p class="text-xs font-semibold">{{ healthLabel(h) }}</p>
                            <p class="font-mono text-[11px] text-[var(--dn-text-muted)]">{{ h.approved_items }}/{{ h.total_items }} approved</p>
                          </div>
                        </div>
                      }
                    </div>

                    <div class="mt-5 grid grid-cols-2 gap-3" [class.sm:grid-cols-4]="isProjectAdmin()" [class.sm:grid-cols-3]="!isProjectAdmin()">
                      <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                        <p class="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--dn-text-subtle)]">Taxonomy</p>
                        <p class="dn-data-value mt-2 text-2xl font-bold">{{ p.classes.length }}</p>
                        <p class="dn-caption mt-1">Label classes</p>
                      </div>
                      <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                        <p class="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--dn-text-subtle)]">Assets</p>
                        <p class="dn-data-value mt-2 text-2xl font-bold">{{ dataItems().length }}</p>
                        <p class="dn-caption mt-1">Uploaded images</p>
                      </div>
                      <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                        <p class="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--dn-text-subtle)]">In review</p>
                        <p class="dn-data-value mt-2 text-2xl font-bold">{{ pendingReviewCount() }}</p>
                        <p class="dn-caption mt-1">Awaiting QA</p>
                      </div>
                      @if (isProjectAdmin()) {
                        <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                          <p class="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--dn-text-subtle)]">Access</p>
                          <p class="dn-data-value mt-2 text-2xl font-bold">{{ accessCount() }}</p>
                          <p class="dn-caption mt-1">Collaborators</p>
                        </div>
                      }
                    </div>
                  </div>

                  <div class="dn-card p-5 lg:col-span-4">
                    <div class="dn-card-header !px-0 !pt-0">
                      <div>
                        <h2 class="dn-card-title">Quick actions</h2>
                        <p class="dn-card-subtitle">Jump directly into a workspace.</p>
                      </div>
                    </div>
                    <div class="mt-4 space-y-2.5">
                      <button type="button" (click)="setSection('taxonomy')" class="dn-list-row w-full text-left">
                        <span class="flex items-center gap-2.5 text-sm font-medium">
                          <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-indigo-500">palette</mat-icon>
                          Label taxonomy & radar
                        </span>
                        <mat-icon class="!text-[17px] !h-[17px] !w-[17px] text-[var(--dn-text-subtle)]">chevron_right</mat-icon>
                      </button>
                      @if (canUploadToProject()) {
                        <button type="button" (click)="setSection('upload')" class="dn-list-row w-full text-left">
                          <span class="flex items-center gap-2.5 text-sm font-medium">
                            <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-cyan-500">cloud_upload</mat-icon>
                            Add project data
                          </span>
                          <mat-icon class="!text-[17px] !h-[17px] !w-[17px] text-[var(--dn-text-subtle)]">chevron_right</mat-icon>
                        </button>
                      } @else {
                        <div
                          class="dn-list-row w-full cursor-not-allowed opacity-70"
                          title="Data upload has been blocked for your account on this project"
                        >
                          <span class="flex items-center gap-2.5 text-sm font-medium text-[var(--dn-text-muted)]">
                            <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-amber-500">block</mat-icon>
                            Add project data
                          </span>
                          <span class="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            Blocked
                          </span>
                        </div>
                      }
                      @if (isProjectAdmin()) {
                        <button type="button" (click)="setSection('assignments')" class="dn-list-row w-full text-left">
                          <span class="flex items-center gap-2.5 text-sm font-medium">
                            <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-indigo-500">assignment_ind</mat-icon>
                            Batch assignments & status
                          </span>
                          <mat-icon class="!text-[17px] !h-[17px] !w-[17px] text-[var(--dn-text-subtle)]">chevron_right</mat-icon>
                        </button>
                        <button type="button" (click)="setSection('access')" class="dn-list-row w-full text-left">
                          <span class="flex items-center gap-2.5 text-sm font-medium">
                            <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-emerald-500">group</mat-icon>
                            Access & collaborators
                          </span>
                          <mat-icon class="!text-[17px] !h-[17px] !w-[17px] text-[var(--dn-text-subtle)]">chevron_right</mat-icon>
                        </button>
                      }
                      <button type="button" (click)="setSection('data')" class="dn-list-row w-full text-left">
                        <span class="flex items-center gap-2.5 text-sm font-medium">
                          <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-amber-500">perm_media</mat-icon>
                          Project data pipeline
                        </span>
                        <mat-icon class="!text-[17px] !h-[17px] !w-[17px] text-[var(--dn-text-subtle)]">chevron_right</mat-icon>
                      </button>
                    </div>
                  </div>
                </div>

                <!-- Annotation Guidelines (visible to Admins and Collaborators in Overview) -->
                <article class="dn-card">
                  <div class="dn-card-header flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p class="dn-eyebrow">Annotator Playbook</p>
                      <h2 class="mt-1 text-base font-semibold tracking-tight">Annotation Guidelines & Visual Examples</h2>
                      <p class="dn-card-subtitle">
                        Instructions and visual reference examples provided by the project administrator for consistent labeling.
                      </p>
                    </div>
                    @if (isProjectAdmin()) {
                      <button
                        type="button"
                        (click)="openGuidelinesModal()"
                        class="dn-btn dn-btn-primary !px-3.5 !py-2 !text-xs shrink-0"
                      >
                        <mat-icon class="!text-[16px] !h-4 !w-4">edit_note</mat-icon>
                        Edit guidelines & upload images
                      </button>
                    }
                  </div>

                  <div class="dn-card-body space-y-5">
                    @if (p.guidelines && p.guidelines.trim()) {
                      <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4 text-sm leading-relaxed text-[var(--dn-text)] whitespace-pre-line">
                        {{ p.guidelines }}
                      </div>
                    } @else {
                      <div class="rounded-xl border border-dashed border-[var(--dn-border)] bg-[var(--dn-surface-subtle)]/60 px-4 py-5 text-sm text-[var(--dn-text-muted)]">
                        @if (isProjectAdmin()) {
                          No project-wide annotation guidelines added yet. Click <strong>Edit guidelines &amp; upload images</strong> to write rules and upload reference examples for your collaborators.
                        } @else {
                          No general guidelines have been published by the administrator yet. Review the label class details below before annotating.
                        }
                      </div>
                    }

                    @if ((p.guideline_images?.length ?? 0) > 0) {
                      <div>
                        <p class="dn-label mb-2.5">Guideline Reference Images ({{ p.guideline_images?.length }})</p>
                        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                          @for (img of p.guideline_images ?? []; track img.id) {
                            <div class="group overflow-hidden rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)]">
                              <div class="relative aspect-video overflow-hidden bg-slate-950">
                                <img
                                  [src]="api.resolveAssetUrl(img.file_url)"
                                  [alt]="img.caption || img.file_name"
                                  (click)="openPreviewImage(img, 'Project Guideline')"
                                  class="h-full w-full cursor-zoom-in object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                                <span
                                  class="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider backdrop-blur-md"
                                  [class]="exampleTypeBadgeClass(img.example_type)"
                                >
                                  {{ exampleTypeLabel(img.example_type) }}
                                </span>
                                @if (isProjectAdmin()) {
                                  <button
                                    type="button"
                                    (click)="deleteGuidelineImage(img.id)"
                                    class="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-950/75 text-rose-300 opacity-100 sm:opacity-0 transition-opacity hover:bg-rose-600 hover:text-white sm:group-hover:opacity-100"
                                    title="Remove guideline image"
                                  >
                                    <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                                  </button>
                                }
                              </div>
                              <div class="p-2.5">
                                <p class="text-xs font-medium text-[var(--dn-text)] line-clamp-2">
                                  {{ img.caption || img.file_name }}
                                </p>
                              </div>
                            </div>
                          }
                        </div>
                      </div>
                    }
                  </div>
                </article>

                <!-- Label Class Guide in Overview -->
                <article class="dn-card">
                  <div class="dn-card-header flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p class="dn-eyebrow">Class Reference Guide</p>
                      <h2 class="mt-1 text-base font-semibold tracking-tight">Label Class Details & Examples</h2>
                      <p class="dn-card-subtitle">
                        Understand each class definition and inspect visual reference examples before annotating.
                      </p>
                    </div>
                    @if (isProjectAdmin()) {
                      <button type="button" (click)="setSection('taxonomy')" class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs">
                        <mat-icon class="!text-[16px] !h-4 !w-4">tune</mat-icon>
                        Manage classes & radar
                      </button>
                    }
                  </div>

                  <div class="dn-card-body">
                    @if (p.classes.length === 0) {
                      <dn-empty-state
                        icon="palette"
                        title="No label classes defined"
                        description="Add label classes so annotators know what categories to label."
                      />
                    } @else {
                      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                        @for (cls of p.classes; track cls.id) {
                          <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4 flex flex-col justify-between gap-3">
                            <div class="space-y-2">
                              <div class="flex items-center justify-between gap-2">
                                <div class="flex items-center gap-2 min-w-0">
                                  <span class="h-3 w-3 rounded-full shrink-0 ring-2 ring-white/20" [style.backgroundColor]="cls.color"></span>
                                  <h3 class="text-sm font-semibold truncate">{{ cls.name }}</h3>
                                </div>
                                <div class="flex items-center gap-1.5 shrink-0">
                                  <span class="dn-chip font-mono !text-[10px]">{{ cls.image_count ?? 0 }} labeled</span>
                                  @if (isProjectAdmin()) {
                                    <button
                                      type="button"
                                      (click)="openEditClassModal(cls)"
                                      class="dn-btn dn-btn-ghost !px-2 !py-1 !text-[11px]"
                                      title="Edit class details & upload images"
                                    >
                                      <mat-icon class="!text-[14px] !h-3.5 !w-3.5">edit</mat-icon>
                                      Edit
                                    </button>
                                  }
                                </div>
                              </div>

                              <p class="text-xs leading-relaxed text-[var(--dn-text-muted)] whitespace-pre-line">
                                {{ cls.description || 'No detailed class instructions provided yet.' }}
                              </p>
                            </div>

                            @if ((cls.reference_images?.length ?? 0) > 0) {
                              <div>
                                <p class="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--dn-text-subtle)] mb-1.5">
                                  Reference examples ({{ cls.reference_images?.length }})
                                </p>
                                <div class="flex flex-wrap gap-2">
                                  @for (ref of cls.reference_images ?? []; track ref.id) {
                                    <button
                                      type="button"
                                      (click)="openPreviewImage(ref, cls.name)"
                                      class="group relative h-16 w-20 overflow-hidden rounded-lg border border-[var(--dn-border)] bg-slate-950 text-left"
                                      [title]="ref.caption || ref.file_name"
                                    >
                                      <img
                                        [src]="api.resolveAssetUrl(ref.file_url)"
                                        [alt]="ref.caption || cls.name"
                                        class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                      />
                                      <span
                                        class="absolute bottom-1 left-1 rounded px-1 py-0.2 text-[9px] font-semibold uppercase"
                                        [class]="exampleTypeBadgeClass(ref.example_type)"
                                      >
                                        {{ exampleTypeShort(ref.example_type) }}
                                      </span>
                                    </button>
                                  }
                                </div>
                              </div>
                            }
                          </div>
                        }
                      </div>
                    }
                  </div>
                </article>
              </section>
            }

            @case ('taxonomy') {
              <section class="dn-slide-up space-y-5">
                <!-- Class Imbalance & Confusion Radar -->
                <article class="dn-card">
                  <div class="dn-card-header flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p class="dn-eyebrow">Diagnostics</p>
                      <h2 class="mt-1 text-base font-semibold tracking-tight">Class Imbalance &amp; Confusion Radar</h2>
                      <p class="dn-card-subtitle">
                        Live label distribution balance, QA revision friction per class, and co-occurring / overlapping class pairs.
                      </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                      @if (classRadar(); as radar) {
                        <span class="dn-chip font-mono">Balance {{ radar.balance_score }}%</span>
                        <span class="dn-chip font-mono">
                          Skew {{ radar.imbalance_ratio > 0 ? radar.imbalance_ratio + 'x' : '—' }}
                        </span>
                        <span class="dn-chip font-mono">{{ radar.total_annotations }} annotations</span>
                      }
                      <button
                        type="button"
                        (click)="loadClassRadar(p.id)"
                        [disabled]="loadingRadar()"
                        class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                      >
                        <mat-icon class="!text-[15px] !h-4 !w-4">refresh</mat-icon>
                        {{ loadingRadar() ? 'Refreshing...' : 'Refresh radar' }}
                      </button>
                    </div>
                  </div>

                  <div class="dn-card-body">
                    @if (loadingRadar() && !classRadar()) {
                      <p class="dn-caption">Computing live imbalance and confusion telemetry...</p>
                    } @else if (classRadar(); as radar) {
                      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
                        <!-- Left: SVG Radar + Summary -->
                        <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4 lg:col-span-5 flex flex-col justify-between">
                          <div class="flex items-center justify-between gap-2 mb-2">
                            <span class="text-xs font-semibold">Coverage &amp; QA Stability Radar</span>
                            <div class="flex items-center gap-3 text-[11px] text-[var(--dn-text-muted)]">
                              <span class="inline-flex items-center gap-1">
                                <span class="h-2 w-2 rounded-full bg-cyan-500"></span> Share
                              </span>
                              <span class="inline-flex items-center gap-1">
                                <span class="h-2 w-2 rounded-full bg-indigo-500"></span> Stability
                              </span>
                            </div>
                          </div>

                          @if (radar.classes.length >= 3) {
                            <div class="mx-auto w-full max-w-[290px]">
                              <svg viewBox="0 0 280 280" class="w-full h-auto overflow-visible">
                                @for (ring of [0.25, 0.5, 0.75, 1]; track ring) {
                                  <polygon
                                    [attr.points]="radarRingPoints(radar.classes.length, ring)"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1"
                                    class="text-slate-300/70 dark:text-slate-700/70"
                                  />
                                }
                                @for (cls of radar.classes; track cls.class_id; let idx = $index) {
                                  <line
                                    x1="140"
                                    y1="140"
                                    [attr.x2]="radarAxisPoint(idx, radar.classes.length, 1).x"
                                    [attr.y2]="radarAxisPoint(idx, radar.classes.length, 1).y"
                                    stroke="currentColor"
                                    stroke-width="1"
                                    class="text-slate-300/70 dark:text-slate-700/70"
                                  />
                                  <text
                                    [attr.x]="radarAxisPoint(idx, radar.classes.length, 1.17).x"
                                    [attr.y]="radarAxisPoint(idx, radar.classes.length, 1.17).y"
                                    text-anchor="middle"
                                    dominant-baseline="middle"
                                    class="fill-[var(--dn-text)] text-[10px] font-medium"
                                  >
                                    {{ cls.class_name.length > 12 ? cls.class_name.slice(0, 11) + '…' : cls.class_name }}
                                  </text>
                                }
                                <polygon
                                  [attr.points]="radarStabilityPolygon(radar.classes)"
                                  fill="rgba(99, 102, 241, 0.16)"
                                  stroke="#6366f1"
                                  stroke-width="2"
                                />
                                <polygon
                                  [attr.points]="radarSharePolygon(radar.classes)"
                                  fill="rgba(6, 182, 212, 0.22)"
                                  stroke="#06b6d4"
                                  stroke-width="2"
                                />
                              </svg>
                            </div>
                          } @else {
                            <div class="my-auto rounded-lg border border-dashed border-[var(--dn-border)] p-5 text-center text-xs text-[var(--dn-text-muted)]">
                              Polar radar renders cleanly once at least 3 label classes are defined. Class metrics &amp; skew bars appear on the right.
                            </div>
                          }

                          @if (radar.alerts.length > 0) {
                            <div class="mt-3 space-y-1.5">
                              @for (alert of radar.alerts; track $index) {
                                <div class="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-800 dark:text-amber-300">
                                  <mat-icon class="!text-[15px] !h-4 !w-4 shrink-0 mt-0.5">warning_amber</mat-icon>
                                  <span>{{ alert }}</span>
                                </div>
                              }
                            </div>
                          } @else if (radar.total_annotations > 0) {
                            <div class="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                              <mat-icon class="!text-[15px] !h-4 !w-4 shrink-0">verified</mat-icon>
                              <span>Class distribution and QA stability look well balanced.</span>
                            </div>
                          }
                        </div>

                        <!-- Right: Class Distribution + Confusion Pairs -->
                        <div class="space-y-4 lg:col-span-7">
                          <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                            <div class="flex items-center justify-between gap-2 mb-3">
                              <span class="text-xs font-semibold">Per-Class Volume, Share &amp; QA Stability</span>
                              <span class="font-mono text-[11px] text-[var(--dn-text-muted)]">
                                {{ radar.zero_sample_classes }} empty · {{ radar.total_annotated_images }} annotated images
                              </span>
                            </div>
                            <div class="space-y-3">
                              @for (m of radar.classes; track m.class_id) {
                                <div class="space-y-1">
                                  <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div class="flex items-center gap-2">
                                      <span class="h-2.5 w-2.5 rounded-full" [style.backgroundColor]="m.class_color"></span>
                                      <span class="font-medium">{{ m.class_name }}</span>
                                      <span class="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase" [class]="imbalanceBadgeClass(m.imbalance_status)">
                                        {{ imbalanceLabel(m.imbalance_status) }}
                                      </span>
                                    </div>
                                    <div class="flex items-center gap-3 font-mono text-[11px] text-[var(--dn-text-muted)]">
                                      <span>{{ m.annotation_count }} boxes ({{ m.share_percent }}%)</span>
                                      <span>{{ m.image_count }} img</span>
                                      <span [class.text-amber-600]="m.revision_hits > 0" [class.dark:text-amber-300]="m.revision_hits > 0">
                                        {{ m.stability_score }}% QA pass
                                      </span>
                                    </div>
                                  </div>
                                  <div class="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                                    <div
                                      class="h-full rounded-full transition-all duration-300"
                                      [style.width.%]="m.share_percent"
                                      [style.backgroundColor]="m.class_color"
                                    ></div>
                                  </div>
                                </div>
                              } @empty {
                                <p class="dn-caption">No classes defined yet.</p>
                              }
                            </div>
                          </div>

                          <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                            <div class="flex items-center justify-between gap-2 mb-3">
                              <span class="text-xs font-semibold">Class Overlap &amp; Confusion Pairs</span>
                              <span class="text-[11px] text-[var(--dn-text-muted)]">Detects overlapping labels &amp; shared QA revisions</span>
                            </div>
                            @if (radar.confusion_pairs.length === 0) {
                              <p class="dn-caption">No overlapping or confused class pairs detected across annotated images yet.</p>
                            } @else {
                              <div class="space-y-2">
                                @for (pair of radar.confusion_pairs; track pair.class_a_id + pair.class_b_id) {
                                  <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--dn-border)] bg-[var(--dn-surface)] px-3 py-2">
                                    <div class="flex items-center gap-2 text-xs font-medium">
                                      <span class="inline-flex items-center gap-1.5">
                                        <span class="h-2 w-2 rounded-full" [style.backgroundColor]="pair.class_a_color"></span>
                                        {{ pair.class_a_name }}
                                      </span>
                                      <span class="text-[var(--dn-text-subtle)]">↔</span>
                                      <span class="inline-flex items-center gap-1.5">
                                        <span class="h-2 w-2 rounded-full" [style.backgroundColor]="pair.class_b_color"></span>
                                        {{ pair.class_b_name }}
                                      </span>
                                    </div>
                                    <div class="flex items-center gap-2">
                                      <span class="text-[11px] text-[var(--dn-text-muted)]">{{ pair.summary }}</span>
                                      <span class="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase" [class]="confusionSeverityClass(pair.severity)">
                                        {{ pair.severity }}
                                      </span>
                                    </div>
                                  </div>
                                }
                              </div>
                            }
                          </div>
                        </div>
                      </div>
                    }
                  </div>
                </article>

                <article class="dn-card">
                <div class="dn-card-header flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p class="dn-eyebrow">Taxonomy</p>
                    <h2 class="mt-1 text-base font-semibold tracking-tight">Label classes</h2>
                    <p class="dn-card-subtitle">Define the classes, details, reference images, and overlay colors available in Annotation Studio.</p>
                  </div>

                  <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-2.5">
                    @if (p.classes.length > 0) {
                      <div class="relative w-full min-w-0 sm:w-auto sm:min-w-[200px]">
                        <mat-icon class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 !text-[16px] !h-4 !w-4 text-[var(--dn-text-subtle)]">search</mat-icon>
                        <input
                          type="search"
                          [ngModel]="classSearch()"
                          (ngModelChange)="classSearch.set($event)"
                          placeholder="Search classes..."
                          class="dn-input !py-1.5 !pl-8 !text-xs"
                        />
                      </div>
                    }
                    <span class="dn-chip font-mono">{{ p.classes.length }} defined</span>
                    @if (isProjectAdmin()) {
                      <button type="button" (click)="openAddClassModal()" class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs">
                        <mat-icon class="!text-[16px] !h-4 !w-4">add</mat-icon>
                        Add class
                      </button>
                    }
                  </div>
                </div>

                <div class="dn-card-body">
                  @if (p.classes.length === 0) {
                    <dn-empty-state
                      icon="palette"
                      title="No label classes defined"
                      description="Add at least one label class so collaborators can annotate images in this project."
                      [actionLabel]="isProjectAdmin() ? 'Add class' : ''"
                      (actionClick)="openAddClassModal()"
                    />
                  } @else if (filteredClasses().length === 0) {
                    <dn-empty-state
                      icon="search_off"
                      title="No matching classes"
                      description="No classes match your search query."
                    />
                  } @else {
                    <!-- Mobile stacked class cards -->
                    <div class="space-y-2.5 md:hidden">
                      @for (cls of filteredClasses(); track cls.id; let idx = $index) {
                        <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3.5 space-y-2.5">
                          <div class="flex items-start justify-between gap-2">
                            <div class="flex items-center gap-2 min-w-0">
                              <span class="font-mono text-[11px] text-[var(--dn-text-muted)]">#{{ idx + 1 }}</span>
                              <span
                                class="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/20"
                                [style.backgroundColor]="cls.color"
                              ></span>
                              <span class="font-semibold text-sm truncate">{{ cls.name }}</span>
                            </div>
                            <span class="dn-chip font-mono !text-[11px] shrink-0">
                              {{ cls.image_count ?? 0 }} {{ (cls.image_count ?? 0) === 1 ? 'image' : 'images' }}
                            </span>
                          </div>

                          @if (cls.description) {
                            <p class="text-xs text-[var(--dn-text-muted)] line-clamp-2">{{ cls.description }}</p>
                          }

                          <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--dn-border)]">
                            <button
                              type="button"
                              (click)="copyColor(cls.color)"
                              class="dn-chip dn-code !text-[11px]"
                              title="Copy hex color"
                            >
                              <span class="h-2.5 w-2.5 rounded-sm shrink-0" [style.backgroundColor]="cls.color"></span>
                              {{ cls.color.toUpperCase() }}
                            </button>

                            @if (isProjectAdmin()) {
                              <div class="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  (click)="openEditClassModal(cls)"
                                  class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs"
                                >
                                  <mat-icon class="!text-[14px] !h-3.5 !w-3.5">edit</mat-icon>
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  (click)="deleteClass(cls.id)"
                                  class="dn-btn dn-btn-danger !px-2.5 !py-1 !text-xs"
                                  [attr.aria-label]="'Delete class ' + cls.name"
                                >
                                  <mat-icon class="!text-[14px] !h-3.5 !w-3.5">delete_outline</mat-icon>
                                </button>
                              </div>
                            }
                          </div>
                        </div>
                      }
                    </div>

                    <div class="hidden md:block dn-table-wrap">
                      <table class="dn-table">
                        <thead>
                          <tr>
                            <th class="dn-th w-12">#</th>
                            <th class="dn-th">Class</th>
                            <th class="dn-th">Color</th>
                            <th class="dn-th">Images</th>
                            <th class="dn-th">Details</th>
                            <th class="dn-th">Examples</th>
                            @if (isProjectAdmin()) {
                              <th class="dn-th text-right">Actions</th>
                            }
                          </tr>
                        </thead>
                        <tbody>
                          @for (cls of filteredClasses(); track cls.id; let idx = $index) {
                            <tr class="dn-tr">
                              <td class="dn-td font-mono text-xs text-[var(--dn-text-muted)]">{{ idx + 1 }}</td>
                              <td class="dn-td">
                                <div class="flex items-center gap-2.5">
                                  <span
                                    class="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/20"
                                    [style.backgroundColor]="cls.color"
                                  ></span>
                                  <span class="font-medium text-sm">{{ cls.name }}</span>
                                </div>
                              </td>
                              <td class="dn-td">
                                <button
                                  type="button"
                                  (click)="copyColor(cls.color)"
                                  class="dn-chip dn-code !text-[11px] hover:border-[var(--dn-accent)] transition-colors"
                                  title="Copy hex color"
                                >
                                  <span class="h-2.5 w-2.5 rounded-sm shrink-0" [style.backgroundColor]="cls.color"></span>
                                  {{ cls.color.toUpperCase() }}
                                </button>
                              </td>
                              <td class="dn-td">
                                <span class="dn-chip font-mono !text-[11px]">
                                  {{ cls.image_count ?? 0 }} {{ (cls.image_count ?? 0) === 1 ? 'image' : 'images' }}
                                </span>
                              </td>
                              <td class="dn-td text-xs text-[var(--dn-text-muted)] max-w-[280px] truncate" [title]="cls.description || ''">
                                {{ cls.description || '—' }}
                              </td>
                              <td class="dn-td">
                                @if ((cls.reference_images?.length ?? 0) > 0) {
                                  <div class="flex items-center gap-1.5">
                                    @for (ref of (cls.reference_images ?? []).slice(0, 3); track ref.id) {
                                      <button
                                        type="button"
                                        (click)="openPreviewImage(ref, cls.name)"
                                        class="h-8 w-10 overflow-hidden rounded border border-[var(--dn-border)] bg-slate-950"
                                        [title]="ref.caption || ref.file_name"
                                      >
                                        <img
                                          [src]="api.resolveAssetUrl(ref.file_url)"
                                          [alt]="ref.caption || cls.name"
                                          class="h-full w-full object-cover"
                                        />
                                      </button>
                                    }
                                    @if ((cls.reference_images?.length ?? 0) > 3) {
                                      <span class="dn-code !text-[10px]">+{{ (cls.reference_images?.length ?? 0) - 3 }}</span>
                                    }
                                  </div>
                                } @else {
                                  <span class="text-xs text-[var(--dn-text-subtle)]">—</span>
                                }
                              </td>
                              @if (isProjectAdmin()) {
                                <td class="dn-td text-right">
                                  <div class="inline-flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      (click)="openEditClassModal(cls)"
                                      class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs"
                                      [attr.aria-label]="'Edit class ' + cls.name"
                                      title="Edit class details & reference images"
                                    >
                                      <mat-icon class="!text-[15px] !h-4 !w-4">edit</mat-icon>
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      (click)="deleteClass(cls.id)"
                                      class="dn-btn dn-btn-danger !px-2.5 !py-1 !text-xs"
                                      [attr.aria-label]="'Delete class ' + cls.name"
                                      title="Delete class"
                                    >
                                      <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              }
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                </div>
                </article>
              </section>
            }

            @case ('upload') {
              @if (!canUploadToProject()) {
                <section class="dn-slide-up dn-card">
                  <div class="dn-card-header">
                    <div>
                      <p class="dn-eyebrow">Ingestion</p>
                      <h2 class="mt-1 text-base font-semibold tracking-tight">Add project data</h2>
                    </div>
                  </div>
                  <div class="dn-card-body">
                    <div class="flex flex-col items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/5 px-6 py-12 text-center">
                      <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        <mat-icon class="!text-[26px] !h-[26px] !w-[26px]">block</mat-icon>
                      </div>
                      <h3 class="mt-4 text-base font-semibold">Data upload is disabled for your account</h3>
                      <p class="mt-1.5 max-w-md text-sm text-[var(--dn-text-muted)]">
                        A project administrator has blocked collaborator image uploads on <strong>{{ p.name }}</strong>. You can still view project guidelines, inspect classes, and complete assigned annotations.
                      </p>
                    </div>
                  </div>
                </section>
              } @else {
              <section class="dn-slide-up dn-card">
                <div class="dn-card-header">
                  <div>
                    <p class="dn-eyebrow">Ingestion</p>
                    <h2 class="mt-1 text-base font-semibold tracking-tight">Add project data</h2>
                    <p class="dn-card-subtitle">Uploaded images enter Data Review before they are released for annotation.</p>
                  </div>
                </div>

                <div class="dn-card-body grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div class="lg:col-span-8">
                    <div
                      class="rounded-2xl border-2 border-dashed px-4 py-8 sm:px-6 sm:py-12 text-center transition-colors"
                      [class.border-indigo-500]="dragging()"
                      [class.bg-indigo-500/5]="dragging()"
                      [class.border-[var(--dn-border)]]="!dragging()"
                      [class.bg-[var(--dn-bg)]]="!dragging()"
                      (dragover)="onDragOver($event)"
                      (dragleave)="onDragLeave()"
                      (drop)="onDrop($event)"
                    >
                      <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                        <mat-icon class="!text-[26px] !h-[26px] !w-[26px]">cloud_upload</mat-icon>
                      </div>
                      <p class="mt-4 text-base font-semibold">Drop images or folders here</p>
                      <p class="dn-caption mt-1.5">
                        PNG, JPG, JPEG, GIF, and WEBP. Upload individual images, multi-file batches, or entire folders.
                      </p>
                      <div class="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                        <label class="dn-btn dn-btn-primary !cursor-pointer">
                          <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">add_photo_alternate</mat-icon>
                          Choose files
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            (change)="onFilesSelected($event)"
                            class="sr-only"
                          />
                        </label>
                        <label class="dn-btn dn-btn-secondary !cursor-pointer">
                          <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">drive_folder_upload</mat-icon>
                          Choose folder
                          <input
                            type="file"
                            webkitdirectory
                            directory
                            multiple
                            (change)="onFolderSelected($event)"
                            class="sr-only"
                          />
                        </label>
                      </div>
                    </div>

                    <!-- 3-Step Upload Stepper -->
                    @if (scanningUploads() || scannedUploads().length > 0 || s3UploadRecords().length > 0) {
                      <div class="mt-5 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3">
                        <div class="grid grid-cols-3 gap-2 text-xs">
                          <div
                            class="flex items-center gap-2 rounded-lg px-2.5 py-2 font-medium transition-colors"
                            [class.bg-indigo-500/15]="uploadWizardStep() === 'preview'"
                            [class.text-indigo-700]="uploadWizardStep() === 'preview'"
                            [class.dark:text-indigo-300]="uploadWizardStep() === 'preview'"
                            [class.text-emerald-700]="uploadWizardStep() !== 'preview'"
                            [class.dark:text-emerald-300]="uploadWizardStep() !== 'preview'"
                          >
                            <span class="dn-code !text-[10px]">01</span>
                            <span class="truncate">Preview Images</span>
                          </div>
                          <div
                            class="flex items-center gap-2 rounded-lg px-2.5 py-2 font-medium transition-colors"
                            [class.bg-indigo-500/15]="uploadWizardStep() === 'uploading'"
                            [class.text-indigo-700]="uploadWizardStep() === 'uploading'"
                            [class.dark:text-indigo-300]="uploadWizardStep() === 'uploading'"
                            [class.text-emerald-700]="uploadWizardStep() === 'complete' && s3SubmittedCount() > 0"
                            [class.dark:text-emerald-300]="uploadWizardStep() === 'complete' && s3SubmittedCount() > 0"
                            [class.text-[var(--dn-text-muted)]]="uploadWizardStep() === 'preview'"
                          >
                            <span class="dn-code !text-[10px]">02</span>
                            <span class="truncate">Upload Data</span>
                          </div>
                          <div
                            class="flex items-center gap-2 rounded-lg px-2.5 py-2 font-medium transition-colors"
                            [class.bg-indigo-500/15]="uploadWizardStep() === 'complete'"
                            [class.text-indigo-700]="uploadWizardStep() === 'complete'"
                            [class.dark:text-indigo-300]="uploadWizardStep() === 'complete'"
                            [class.text-[var(--dn-text-muted)]]="uploadWizardStep() !== 'complete'"
                          >
                            <span class="dn-code !text-[10px]">03</span>
                            <span class="truncate">Review Option</span>
                          </div>
                        </div>
                      </div>
                    }

                    @if (scanningUploads()) {
                      <div class="mt-4 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 flex items-center gap-3 text-sm text-indigo-700 dark:text-indigo-300">
                        <mat-icon class="!text-[20px] !h-5 !w-5 animate-spin">sync</mat-icon>
                        <span>Smart Upload Gatekeeper is preparing previews and checking SHA-256 hashes, blur, brightness, and resolution...</span>
                      </div>
                    } @else if (uploadWizardStep() === 'preview' && scannedUploads().length > 0) {
                      <div class="mt-4 space-y-3">
                        @if (flaggedUploadCount() > 0) {
                          <div class="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3" role="alert">
                            <div class="flex items-start gap-2.5">
                              <mat-icon class="!text-[20px] !h-5 !w-5 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5">
                                warning_amber
                              </mat-icon>
                              <div class="text-xs space-y-1">
                                <p class="text-sm font-semibold text-amber-900 dark:text-amber-200">
                                  Gatekeeper flagged {{ flaggedUploadCount() }} {{ flaggedUploadCount() === 1 ? 'image' : 'images' }}
                                </p>
                                <p class="text-amber-800 dark:text-amber-300">
                                  Preview each image below and choose which ones to upload to the project. Warnings and duplicate match evidence are preserved for Admin Data Review.
                                </p>
                              </div>
                            </div>

                            <div class="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                (click)="dropFlaggedUploads()"
                                class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                              >
                                <mat-icon class="!text-[15px] !h-4 !w-4">filter_alt</mat-icon>
                                Drop flagged ({{ flaggedUploadCount() }})
                              </button>
                              @if (cleanUploadCount() > 0) {
                                <button
                                  type="button"
                                  (click)="selectCleanUploads()"
                                  class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                                >
                                  <mat-icon class="!text-[15px] !h-4 !w-4">check_box</mat-icon>
                                  Select {{ cleanUploadCount() }} clean
                                </button>
                                <button
                                  type="button"
                                  (click)="startS3Upload(true)"
                                  class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
                                >
                                  <mat-icon class="!text-[15px] !h-4 !w-4">cloud_upload</mat-icon>
                                  Upload {{ cleanUploadCount() }} clean data
                                </button>
                              }
                            </div>
                          </div>
                        }

                        <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                          <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
                            <div class="flex flex-wrap items-center gap-2">
                              <label class="inline-flex items-center gap-2 text-xs font-medium text-[var(--dn-text)] cursor-pointer select-none pr-1">
                                <input
                                  type="checkbox"
                                  [checked]="allScannedSelected()"
                                  [indeterminate]="someScannedSelected() && !allScannedSelected()"
                                  (change)="toggleSelectAllUploads()"
                                  class="h-4 w-4 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500"
                                />
                                Select all
                              </label>
                              <span class="dn-chip !bg-indigo-500/10 !text-indigo-700 dark:!text-indigo-300 !border-indigo-500/20">
                                {{ selectedUploadCount() }}/{{ scannedUploads().length }} selected
                              </span>
                              <span class="dn-chip !bg-emerald-500/10 !text-emerald-700 dark:!text-emerald-300 !border-emerald-500/20">
                                {{ cleanUploadCount() }} clean
                              </span>
                              @if (flaggedUploadCount() > 0) {
                                <span class="dn-chip !bg-amber-500/10 !text-amber-700 dark:!text-amber-300 !border-amber-500/20">
                                  {{ flaggedUploadCount() }} flagged
                                </span>
                              }
                            </div>
                            <div class="flex flex-wrap items-center gap-2">
                              @if (selectedUploadCount() > 0) {
                                <button
                                  type="button"
                                  (click)="dropSelectedUploads()"
                                  class="dn-btn dn-btn-ghost !px-2 !py-1 !text-xs text-rose-600 dark:text-rose-400"
                                >
                                  Drop selected ({{ selectedUploadCount() }})
                                </button>
                              }
                              <button type="button" (click)="clearSelectedFiles()" class="dn-btn dn-btn-ghost !px-2 !py-1 !text-xs">
                                Clear all
                              </button>
                              <button
                                type="button"
                                (click)="startS3Upload(false)"
                                [disabled]="selectedUploadCount() === 0"
                                class="dn-btn dn-btn-primary !py-2 !text-xs"
                              >
                                <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">cloud_upload</mat-icon>
                                Upload data ({{ selectedUploadCount() }})
                              </button>
                            </div>
                          </div>

                          <!-- Single Unified Preview Card Grid -->
                          <div class="max-h-[34rem] overflow-y-auto pr-1">
                            <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                              @for (entry of scannedUploads(); track entry.uid) {
                                <article
                                  class="group flex flex-col overflow-hidden rounded-xl border transition-all"
                                  [class.ring-2]="isUploadSelected(entry.uid)"
                                  [class.ring-indigo-500]="isUploadSelected(entry.uid)"
                                  [class.border-rose-500/50]="entry.hasErrors"
                                  [class.bg-rose-500/5]="entry.hasErrors"
                                  [class.border-amber-500/50]="!entry.hasErrors && entry.hasWarnings"
                                  [class.bg-amber-500/5]="!entry.hasErrors && entry.hasWarnings"
                                  [class.border-[var(--dn-border)]]="!entry.hasWarnings"
                                  [class.bg-[var(--dn-surface)]]="!entry.hasWarnings"
                                >
                                  <div class="relative h-28 w-full overflow-hidden bg-slate-950">
                                    <label
                                      class="absolute left-1.5 top-1.5 z-20 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-white/25 bg-slate-900/80 shadow-sm"
                                      title="Select image for upload"
                                    >
                                      <input
                                        type="checkbox"
                                        [checked]="isUploadSelected(entry.uid)"
                                        (change)="toggleUploadSelection(entry.uid)"
                                        [aria-label]="'Select ' + entry.file.name"
                                        class="h-3.5 w-3.5 rounded border-white/40 text-indigo-500 focus:ring-indigo-500 cursor-pointer"
                                      />
                                    </label>

                                    <button
                                      type="button"
                                      (click)="removeScannedUpload(entry.uid)"
                                      class="absolute right-1.5 top-1.5 z-20 inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/20 bg-slate-900/85 text-rose-300 shadow-sm transition-colors hover:bg-rose-600 hover:text-white"
                                      title="Delete image from upload queue"
                                      aria-label="Delete image from upload queue"
                                    >
                                      <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                                    </button>

                                    <button
                                      type="button"
                                      (click)="previewStagedEntry.set(entry)"
                                      class="block h-full w-full focus:outline-none"
                                      title="Click to inspect full-size preview and flags"
                                    >
                                      <img
                                        [src]="entry.previewUrl"
                                        [alt]="entry.file.name"
                                        class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                      />
                                      <span class="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/0 opacity-0 transition-all group-hover:bg-slate-950/40 group-hover:opacity-100">
                                        <mat-icon class="!text-[20px] !h-5 !w-5 text-white">zoom_in</mat-icon>
                                      </span>
                                    </button>

                                    <div class="pointer-events-none absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1">
                                      @if (entry.hasErrors) {
                                        <span class="inline-flex items-center gap-1 rounded-full bg-rose-600/95 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                                          <mat-icon class="!text-[11px] !h-3 !w-3">error_outline</mat-icon>
                                          Duplicate / Flagged
                                        </span>
                                      } @else if (entry.hasWarnings) {
                                        <span class="inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2 py-0.5 text-[10px] font-semibold text-slate-950 shadow-sm">
                                          <mat-icon class="!text-[11px] !h-3 !w-3">warning_amber</mat-icon>
                                          Flagged ({{ entry.flags.length }})
                                        </span>
                                      } @else {
                                        <span class="inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                                          Clean
                                        </span>
                                      }
                                    </div>
                                  </div>

                                  <div class="flex flex-1 flex-col gap-1.5 p-2.5">
                                    <div class="min-w-0">
                                      <p class="truncate text-xs font-semibold text-[var(--dn-text)]" [title]="entry.file.name">
                                        {{ entry.file.name }}
                                      </p>
                                      <p class="mt-0.5 font-mono text-[10px] text-[var(--dn-text-muted)] truncate">
                                        {{ entry.width }}×{{ entry.height }} · Blur {{ entry.blurScore }}
                                      </p>
                                      @if (relativeFolderPath(entry.file); as relPath) {
                                        <span class="mt-1 inline-block max-w-full truncate rounded bg-slate-500/10 px-1.5 py-0.5 font-mono text-[10px] text-[var(--dn-text-muted)]" [title]="relPath">
                                          {{ relPath }}
                                        </span>
                                      }
                                    </div>

                                    @if (entry.flags.length > 0) {
                                      <div class="flex flex-wrap gap-1">
                                        @for (flag of entry.flags.slice(0, 2); track flag.code) {
                                          <span
                                            class="inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                                            [class.bg-rose-500/15]="flag.severity === 'error'"
                                            [class.text-rose-700]="flag.severity === 'error'"
                                            [class.dark:text-rose-300]="flag.severity === 'error'"
                                            [class.bg-amber-500/15]="flag.severity !== 'error'"
                                            [class.text-amber-800]="flag.severity !== 'error'"
                                            [class.dark:text-amber-300]="flag.severity !== 'error'"
                                            [title]="flag.message"
                                          >
                                            <span class="truncate">{{ flag.message }}</span>
                                          </span>
                                        }
                                      </div>
                                    }

                                    @if (entry.matches.length > 0) {
                                      <button
                                        type="button"
                                        (click)="previewStagedEntry.set(entry)"
                                        class="mt-auto flex items-center gap-1.5 rounded-lg border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-1 text-left text-[10px] hover:border-amber-500/50"
                                        title="Compare duplicate match"
                                      >
                                        <img
                                          [src]="api.resolveAssetUrl(entry.matches[0].file_url)"
                                          [alt]="entry.matches[0].file_name"
                                          class="h-5 w-6 shrink-0 rounded object-cover bg-slate-950"
                                        />
                                        <span class="min-w-0 flex-1 truncate text-[var(--dn-text)]">
                                          {{ entry.matches[0].similarity_percent }}% match · {{ entry.matches[0].file_name }}
                                        </span>
                                      </button>
                                    }
                                  </div>
                                </article>
                              }
                            </div>
                          </div>
                        </div>
                      </div>
                    } @else if (s3UploadRecords().length > 0) {
                      <!-- Step 2 & 3: Per-image Upload Status + Option for Review -->
                      <div class="mt-4 space-y-3">
                        <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4 space-y-3">
                          <div class="flex flex-wrap items-center justify-between gap-3">
                            <div class="space-y-1">
                              <div class="flex flex-wrap items-center gap-2">
                                <span class="text-sm font-semibold text-[var(--dn-text)]">
                                  Upload Progress
                                </span>
                                <span class="dn-chip !bg-indigo-500/10 !text-indigo-700 dark:!text-indigo-300 !border-indigo-500/20">
                                  {{ s3CompletedCount() }} / {{ s3UploadRecords().length }} uploaded
                                </span>
                                @if (s3FailedCount() > 0) {
                                  <span class="dn-chip !bg-rose-500/10 !text-rose-700 dark:!text-rose-300 !border-rose-500/20">
                                    {{ s3FailedCount() }} failed
                                  </span>
                                }
                              </div>
                              <p class="dn-caption">
                                Each image is uniquely renamed and uploaded to the project before entering Data Review.
                              </p>
                            </div>

                            <div class="flex flex-wrap items-center gap-2">
                              @if (s3FailedCount() > 0 && !uploading()) {
                                <button
                                  type="button"
                                  (click)="retryFailedS3Uploads()"
                                  class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs text-rose-600 dark:text-rose-400"
                                >
                                  <mat-icon class="!text-[15px] !h-4 !w-4">refresh</mat-icon>
                                  Retry failed ({{ s3FailedCount() }})
                                </button>
                              }
                              @if (!uploading()) {
                                <button
                                  type="button"
                                  (click)="resetUploadSession()"
                                  class="dn-btn dn-btn-ghost !px-2.5 !py-1.5 !text-xs"
                                >
                                  Upload another batch
                                </button>
                              }
                            </div>
                          </div>

                          <!-- Progress bar -->
                          <div class="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              class="h-full rounded-full transition-all duration-300"
                              [class.bg-emerald-500]="s3FailedCount() === 0 && !uploading()"
                              [class.bg-indigo-500]="uploading()"
                              [class.bg-amber-500]="s3FailedCount() > 0 && !uploading()"
                              [style.width.%]="s3UploadProgressPercent()"
                            ></div>
                          </div>

                          <!-- Per-image live status list -->
                          <div class="max-h-80 space-y-2 overflow-y-auto pr-1">
                            @for (rec of s3UploadRecords(); track rec.uid) {
                              <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface)] p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div class="flex min-w-0 flex-1 items-center gap-3">
                                  @if (rec.status === 'uploaded' || rec.status === 'submitted') {
                                    <input
                                      type="checkbox"
                                      [checked]="isS3ItemSelectedForReview(rec.uid)"
                                      [disabled]="rec.status === 'submitted' || submittingReview()"
                                      (change)="toggleS3ItemForReview(rec.uid)"
                                      [aria-label]="'Select ' + rec.fileName + ' for review'"
                                      class="h-4 w-4 shrink-0 rounded border-[var(--dn-border)] text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                    />
                                  }
                                  <button
                                    type="button"
                                    (click)="rec.uploadedItem ? inspectedDataItem.set(rec.uploadedItem) : null"
                                    class="h-12 w-14 shrink-0 overflow-hidden rounded-lg border border-[var(--dn-border)] bg-slate-950 focus:outline-none"
                                    title="Preview image"
                                  >
                                    <img
                                      [src]="rec.uploadedItem ? api.resolveAssetUrl(rec.uploadedItem.file_url) : rec.previewUrl"
                                      [alt]="rec.fileName"
                                      class="h-full w-full object-cover"
                                    />
                                  </button>
                                  <div class="min-w-0 flex-1">
                                    <div class="flex flex-wrap items-center gap-2">
                                      <span class="truncate text-xs font-semibold text-[var(--dn-text)]">
                                        {{ rec.uploadedItem?.file_name || rec.fileName }}
                                      </span>
                                      @if (rec.uploadedItem?.original_file_name && rec.uploadedItem!.original_file_name !== rec.uploadedItem!.file_name) {
                                        <span class="text-[10px] text-[var(--dn-text-muted)] truncate">
                                          (orig: {{ rec.uploadedItem!.original_file_name }})
                                        </span>
                                      }
                                    </div>
                                    @if (rec.uploadedItem) {
                                      <p class="mt-0.5 truncate font-mono text-[10px] text-[var(--dn-text-muted)]">
                                        {{ rec.uploadedItem.width }}×{{ rec.uploadedItem.height }} · Stored in project
                                      </p>
                                    } @else if (rec.error) {
                                      <p class="mt-0.5 text-[11px] text-rose-600 dark:text-rose-400">{{ rec.error }}</p>
                                    } @else {
                                      <p class="mt-0.5 text-[11px] text-[var(--dn-text-muted)]">
                                        {{ rec.status === 'uploading' ? 'Uploading image to project...' : 'Waiting in upload queue...' }}
                                      </p>
                                    }
                                  </div>
                                </div>

                                <div class="flex items-center gap-2 shrink-0">
                                  @switch (rec.status) {
                                    @case ('queued') {
                                      <span class="inline-flex items-center gap-1 rounded-full bg-slate-500/15 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                        <mat-icon class="!text-[13px] !h-3.5 !w-3.5">schedule</mat-icon>
                                        Queued
                                      </span>
                                    }
                                    @case ('uploading') {
                                      <span class="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                                        <mat-icon class="!text-[13px] !h-3.5 !w-3.5 animate-spin">sync</mat-icon>
                                        Uploading...
                                      </span>
                                    }
                                    @case ('uploaded') {
                                      <span class="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                        <mat-icon class="!text-[13px] !h-3.5 !w-3.5">cloud_done</mat-icon>
                                        Uploaded
                                      </span>
                                    }
                                    @case ('submitted') {
                                      <span class="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                                        <mat-icon class="!text-[13px] !h-3.5 !w-3.5">fact_check</mat-icon>
                                        In Data Review
                                      </span>
                                    }
                                    @case ('failed') {
                                      <span class="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                        <mat-icon class="!text-[13px] !h-3.5 !w-3.5">error_outline</mat-icon>
                                        Failed
                                      </span>
                                    }
                                  }
                                </div>
                              </div>
                            }
                          </div>

                          <!-- Step 3: Option for Review -->
                          @if (!uploading() && (s3ReadyForReviewCount() > 0 || s3SubmittedCount() > 0)) {
                            <div class="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div class="space-y-0.5">
                                @if (s3ReadyForReviewCount() > 0) {
                                  <p class="text-xs font-semibold text-[var(--dn-text)]">
                                    {{ s3ReadyForReviewCount() }} uploaded image(s) — ready for Data Review
                                  </p>
                                  <p class="text-[11px] text-[var(--dn-text-muted)]">
                                    Select the uploaded images above and send them for Data Review when ready.
                                  </p>
                                } @else {
                                  <p class="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                    {{ s3SubmittedCount() }} image(s) sent to Data Review!
                                  </p>
                                  <p class="text-[11px] text-[var(--dn-text-muted)]">
                                    An admin can now inspect and approve them into the annotation queue.
                                  </p>
                                }
                              </div>

                              <div class="flex flex-wrap items-center gap-2">
                                @if (s3ReadyForReviewCount() > 0) {
                                  <button
                                    type="button"
                                    (click)="toggleSelectAllS3ForReview()"
                                    [disabled]="submittingReview()"
                                    class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                                  >
                                    {{ allS3ReadySelectedForReview() ? 'Clear selection' : 'Select all (' + s3ReadyForReviewCount() + ')' }}
                                  </button>
                                  <button
                                    type="button"
                                    (click)="submitS3ItemsForReview()"
                                    [disabled]="selectedS3ReviewCount() === 0 || submittingReview()"
                                    class="dn-btn dn-btn-primary !px-3.5 !py-1.5 !text-xs"
                                  >
                                    <mat-icon class="!text-[16px] !h-4 !w-4">fact_check</mat-icon>
                                    {{ submittingReview() ? 'Submitting...' : 'Proceed to Review (' + selectedS3ReviewCount() + ')' }}
                                  </button>
                                }
                                @if (isProjectAdmin() && s3SubmittedCount() > 0) {
                                  <a
                                    routerLink="/data-review"
                                    class="dn-btn dn-btn-primary !px-3.5 !py-1.5 !text-xs !bg-emerald-600 !border-emerald-600 hover:!bg-emerald-500"
                                  >
                                    <mat-icon class="!text-[16px] !h-4 !w-4">open_in_new</mat-icon>
                                    Open Data Review
                                  </a>
                                }
                              </div>
                            </div>
                          }
                        </div>
                      </div>
                    }
                  </div>

                  <aside class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4 lg:col-span-4">
                    <p class="dn-eyebrow">Ingestion workflow</p>
                    <h3 class="mt-1 text-sm font-semibold">What happens next</h3>
                    <ol class="mt-4 space-y-4">
                      <li class="flex gap-3">
                        <span class="dn-code">01</span>
                        <div>
                          <p class="text-sm font-medium">Upload</p>
                          <p class="dn-caption">Images are stored with their original dimensions.</p>
                        </div>
                      </li>
                      <li class="flex gap-3">
                        <span class="dn-code">02</span>
                        <div>
                          <p class="text-sm font-medium">Data review</p>
                          <p class="dn-caption">An administrator verifies and approves each image.</p>
                        </div>
                      </li>
                      <li class="flex gap-3">
                        <span class="dn-code">03</span>
                        <div>
                          <p class="text-sm font-medium">Annotate</p>
                          <p class="dn-caption">Approved images move into the annotation queue.</p>
                        </div>
                      </li>
                      <li class="flex gap-3">
                        <span class="dn-code">04</span>
                        <div>
                          <p class="text-sm font-medium">Dataset export</p>
                          <p class="dn-caption">Approved annotations become training-ready exports.</p>
                        </div>
                      </li>
                    </ol>
                  </aside>
                </div>
              </section>
              }
            }

            @case ('access') {
              @if (isProjectAdmin()) {
                <section class="dn-slide-up dn-card">
                  <div class="dn-card-header flex-col gap-4 sm:flex-row sm:items-center">
                    <div>
                      <p class="dn-eyebrow">Access control</p>
                      <h2 class="mt-1 text-base font-semibold tracking-tight">Collaborators & requests</h2>
                      <p class="dn-card-subtitle">Approve pending requests or grant access directly to a registered user.</p>
                    </div>
                    <form (ngSubmit)="grantAccess()" class="flex w-full flex-wrap items-end gap-2 sm:w-auto">
                      <div class="w-full min-w-0 flex-1 sm:w-72 sm:flex-none">
                        <label class="dn-label" for="grant-access-user">Grant access</label>
                        @if (grantableCollaborators().length > 0) {
                          <select id="grant-access-user" name="selectedGrantEmail" [(ngModel)]="grantEmail" class="dn-select !py-2">
                            <option value="">Select collaborator to grant...</option>
                            @for (u of grantableCollaborators(); track u.id) {
                              <option [value]="u.email">{{ u.full_name }} ({{ u.email }}) · {{ u.role }}</option>
                            }
                          </select>
                        } @else if (availableUsers().length > 0) {
                          <select id="grant-access-user" name="selectedGrantEmail" [(ngModel)]="grantEmail" class="dn-select !py-2">
                            <option value="">All existing collaborators already have access</option>
                            @for (u of availableUsers(); track u.id) {
                              <option [value]="u.email">{{ u.full_name }} ({{ u.email }}) · {{ u.role }}</option>
                            }
                          </select>
                        } @else {
                          <input
                            id="grant-access-user"
                            type="email"
                            name="grantEmailInput"
                            [(ngModel)]="grantEmail"
                            placeholder="collaborator@email.com"
                            class="dn-input !py-2"
                          />
                        }
                      </div>
                      <button type="submit" [disabled]="grantingAccess() || !grantEmail.trim()" class="dn-btn dn-btn-primary !py-2">
                        {{ grantingAccess() ? 'Granting...' : 'Grant access' }}
                      </button>
                    </form>
                  </div>

                  <div class="dn-card-body">
                    <div class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                        <p class="dn-caption">Total members</p>
                        <p class="dn-data-value mt-1 text-xl font-bold">{{ p.members?.length ?? 0 }}</p>
                      </div>
                      <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                        <p class="dn-caption">Pending requests</p>
                        <p class="dn-data-value mt-1 text-xl font-bold">{{ pendingMemberCount() }}</p>
                      </div>
                      <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                        <p class="dn-caption">Active collaborators</p>
                        <p class="dn-data-value mt-1 text-xl font-bold">{{ approvedMemberCount() }}</p>
                      </div>
                      <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
                        <p class="dn-caption">Upload blocked</p>
                        <p class="dn-data-value mt-1 text-xl font-bold text-amber-600 dark:text-amber-300">{{ uploadBlockedCount() }}</p>
                      </div>
                    </div>

                    @if (collaboratorCount() > 0) {
                      <div class="mb-4 flex flex-col gap-3 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p class="text-xs font-semibold text-[var(--dn-text)]">Collaborator data upload control</p>
                          <p class="dn-caption mt-0.5">
                            @if (allCollaboratorsUploadBlocked()) {
                              All {{ collaboratorCount() }} collaborators are currently blocked from uploading images to this project.
                            } @else if (uploadBlockedCount() > 0) {
                              {{ uploadBlockedCount() }} of {{ collaboratorCount() }} collaborators have data upload blocked.
                            } @else {
                              All {{ collaboratorCount() }} collaborators can upload images for Data Review.
                            }
                          </p>
                        </div>
                        <div class="flex flex-wrap items-center gap-2 shrink-0">
                          @if (!allCollaboratorsUploadBlocked()) {
                            <button
                              type="button"
                              (click)="setAllCollaboratorsUpload(false)"
                              [disabled]="togglingAllUpload()"
                              class="dn-btn dn-btn-danger !px-3 !py-1.5 !text-xs"
                            >
                              <mat-icon class="!text-[15px] !h-3.5 !w-3.5">block</mat-icon>
                              {{ togglingAllUpload() ? 'Updating...' : 'Block all collaborator uploads' }}
                            </button>
                          }
                          @if (uploadBlockedCount() > 0) {
                            <button
                              type="button"
                              (click)="setAllCollaboratorsUpload(true)"
                              [disabled]="togglingAllUpload()"
                              class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs !bg-emerald-600 hover:!bg-emerald-500 !shadow-none"
                            >
                              <mat-icon class="!text-[15px] !h-3.5 !w-3.5">cloud_upload</mat-icon>
                              {{ togglingAllUpload() ? 'Updating...' : 'Allow all collaborator uploads' }}
                            </button>
                          }
                        </div>
                      </div>
                    }

                    <!-- Mobile stacked collaborator access cards -->
                    <div class="space-y-2.5 md:hidden">
                      @for (m of p.members ?? []; track m.id) {
                        <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3.5 space-y-2.5">
                          <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0">
                              <p class="font-semibold text-sm truncate">{{ m.full_name }}</p>
                              <p class="text-xs text-[var(--dn-text-muted)] truncate">{{ m.email }}</p>
                            </div>
                            <dn-status-badge
                              [label]="memberStatusLabel(m.status)"
                              [tone]="m.status === 'approved' ? 'success' : m.status === 'pending' ? 'warning' : 'danger'"
                            />
                          </div>

                          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dn-border)] pt-2.5">
                            <div class="flex flex-wrap items-center gap-2">
                              <span class="dn-chip !text-[10px] capitalize">{{ m.role }}</span>
                              @if (m.role !== 'admin') {
                                <dn-status-badge
                                  [label]="m.can_upload ? 'Upload allowed' : 'Upload blocked'"
                                  [tone]="m.can_upload ? 'success' : 'danger'"
                                />
                              }
                              @if (m.status === 'approved' && m.role !== 'admin' && m.access_code) {
                                <button
                                  type="button"
                                  (click)="copyAccessCode(m.access_code)"
                                  class="dn-code inline-flex items-center gap-1"
                                  title="Copy permanent 4-digit access code"
                                >
                                  <span class="font-bold tracking-widest">{{ m.access_code }}</span>
                                  <mat-icon class="!text-[12px] !h-3 !w-3 text-[var(--dn-text-subtle)]">content_copy</mat-icon>
                                </button>
                              }
                            </div>

                            @if (m.status === 'pending') {
                              <div class="flex gap-1.5">
                                <button
                                  type="button"
                                  (click)="reviewMember(m.id, 'approved')"
                                  [disabled]="reviewingMemberId() === m.id"
                                  class="dn-btn dn-btn-primary !px-2.5 !py-1 !text-xs !bg-emerald-600 hover:!bg-emerald-500 !shadow-none"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  (click)="reviewMember(m.id, 'rejected')"
                                  [disabled]="reviewingMemberId() === m.id"
                                  class="dn-btn dn-btn-danger !px-2.5 !py-1 !text-xs"
                                >
                                  Reject
                                </button>
                              </div>
                            } @else if (m.user_id !== p.owner_id) {
                              <div class="flex flex-wrap gap-1.5">
                                @if (m.role !== 'admin') {
                                  <button
                                    type="button"
                                    (click)="toggleMemberUploadPermission(m)"
                                    [disabled]="updatingUploadPermId() === m.id"
                                    class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs"
                                  >
                                    <mat-icon class="!text-[14px] !h-3.5 !w-3.5">{{ m.can_upload ? 'block' : 'cloud_upload' }}</mat-icon>
                                    {{ m.can_upload ? 'Block upload' : 'Allow upload' }}
                                  </button>
                                }
                                <button
                                  type="button"
                                  (click)="removeMember(m.id)"
                                  [disabled]="reviewingMemberId() === m.id"
                                  class="dn-btn dn-btn-danger !px-2.5 !py-1 !text-xs"
                                >
                                  Remove
                                </button>
                              </div>
                            } @else {
                              <span class="dn-muted text-xs">Project owner</span>
                            }
                          </div>
                        </div>
                      } @empty {
                        <p class="py-6 text-center text-sm dn-muted">No collaborators or access requests yet.</p>
                      }
                    </div>

                    <div class="hidden md:block dn-table-wrap">
                      <table class="dn-table">
                        <thead>
                          <tr>
                            <th class="dn-th">User</th>
                            <th class="dn-th">Role</th>
                            <th class="dn-th">Status</th>
                            <th class="dn-th">Data Upload</th>
                            <th class="dn-th">Access Code</th>
                            <th class="dn-th text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (m of p.members ?? []; track m.id) {
                            <tr class="dn-tr">
                              <td class="dn-td">
                                <div class="font-medium">{{ m.full_name }}</div>
                                <div class="text-xs text-[var(--dn-text-muted)]">{{ m.email }}</div>
                              </td>
                              <td class="dn-td capitalize text-[var(--dn-text-muted)]">{{ m.role }}</td>
                              <td class="dn-td">
                                <dn-status-badge
                                  [label]="memberStatusLabel(m.status)"
                                  [tone]="m.status === 'approved' ? 'success' : m.status === 'pending' ? 'warning' : 'danger'"
                                />
                              </td>
                              <td class="dn-td">
                                @if (m.role === 'admin') {
                                  <span class="dn-muted text-xs">Always allowed</span>
                                } @else {
                                  <dn-status-badge
                                    [label]="m.can_upload ? 'Allowed' : 'Blocked'"
                                    [tone]="m.can_upload ? 'success' : 'danger'"
                                  />
                                }
                              </td>
                              <td class="dn-td">
                                @if (m.status === 'approved' && m.role !== 'admin' && m.access_code) {
                                  <button
                                    type="button"
                                    (click)="copyAccessCode(m.access_code)"
                                    class="dn-code inline-flex items-center gap-1.5 hover:border-indigo-500/40"
                                    title="Copy permanent 4-digit access code"
                                  >
                                    <span class="font-bold tracking-widest">{{ m.access_code }}</span>
                                    <mat-icon class="!text-[13px] !h-3.5 !w-3.5 text-[var(--dn-text-subtle)]">content_copy</mat-icon>
                                  </button>
                                } @else {
                                  <span class="dn-muted text-xs">—</span>
                                }
                              </td>
                              <td class="dn-td text-right">
                                @if (m.status === 'pending') {
                                  <div class="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      (click)="reviewMember(m.id, 'approved')"
                                      [disabled]="reviewingMemberId() === m.id"
                                      class="dn-btn dn-btn-primary !px-2.5 !py-1.5 !text-xs !bg-emerald-600 hover:!bg-emerald-500 !shadow-none"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      (click)="reviewMember(m.id, 'rejected')"
                                      [disabled]="reviewingMemberId() === m.id"
                                      class="dn-btn dn-btn-danger !px-2.5 !py-1.5 !text-xs"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                } @else if (m.user_id !== p.owner_id) {
                                  <div class="inline-flex items-center justify-end gap-2">
                                    @if (m.role !== 'admin') {
                                      <button
                                        type="button"
                                        (click)="toggleMemberUploadPermission(m)"
                                        [disabled]="updatingUploadPermId() === m.id"
                                        class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                                      >
                                        <mat-icon class="!text-[15px] !h-3.5 !w-3.5">{{ m.can_upload ? 'block' : 'cloud_upload' }}</mat-icon>
                                        {{ m.can_upload ? 'Block upload' : 'Allow upload' }}
                                      </button>
                                    }
                                    <button
                                      type="button"
                                      (click)="removeMember(m.id)"
                                      [disabled]="reviewingMemberId() === m.id"
                                      class="dn-btn dn-btn-danger !px-2.5 !py-1.5 !text-xs"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                } @else {
                                  <span class="dn-muted text-xs">Project owner</span>
                                }
                              </td>
                            </tr>
                          } @empty {
                            <tr>
                              <td class="dn-td py-8 text-center dn-muted" colspan="6">No collaborators or access requests yet.</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              }
            }

            @case ('assignments') {
              @if (isProjectAdmin()) {
                <section class="dn-slide-up space-y-5">
                  @if (assignmentOverview(); as overview) {
                    <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
                      <!-- Assign New Batch Form -->
                      <article class="dn-card lg:col-span-5">
                        <div class="dn-card-header">
                          <div>
                            <p class="dn-eyebrow">Workload Allocation</p>
                            <h2 class="mt-1 text-base font-semibold tracking-tight">Annotate or Assign Batches</h2>
                            <p class="dn-card-subtitle">
                              Split approved unannotated images across collaborators in batches, or label remaining images yourself.
                            </p>
                          </div>
                        </div>

                        <div class="dn-card-body space-y-4">
                          <div class="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-3.5 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p class="text-[10px] font-semibold uppercase tracking-[0.1em] text-indigo-600 dark:text-indigo-300">
                                Unassigned Approved Pool
                              </p>
                              <p class="dn-data-value mt-1 text-2xl font-bold">{{ overview.unassigned_ready_count }}</p>
                              <p class="text-[11px] text-[var(--dn-text-muted)]">images ready for assignment</p>
                            </div>
                            @if (overview.unassigned_ready_count > 0) {
                              <button
                                type="button"
                                (click)="annotateUnassignedMyself(overview)"
                                class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                              >
                                <mat-icon class="!text-[16px] !h-4 !w-4">draw</mat-icon>
                                Annotate myself
                              </button>
                            }
                          </div>

                          @if (overview.collaborators.length === 0) {
                            <div class="rounded-xl border border-dashed border-[var(--dn-border)] p-4 text-xs text-[var(--dn-text-muted)] text-center">
                              No approved collaborators in this project yet. Grant access under the <strong>Access</strong> tab to assign batches.
                            </div>
                          } @else if (overview.unassigned_ready_count === 0) {
                            <div class="rounded-xl border border-dashed border-[var(--dn-border)] p-4 text-xs text-[var(--dn-text-muted)] text-center">
                              No unassigned approved images available right now. Approve more uploads in <strong>Data Review</strong> to create a new batch.
                            </div>
                          } @else {
                            <form (ngSubmit)="submitProjectBatch()" class="space-y-3.5">
                              <div>
                                <label class="dn-label" for="pd-assign-collab">Select Collaborator</label>
                                <select
                                  id="pd-assign-collab"
                                  name="pdAssignCollab"
                                  [(ngModel)]="batchAssigneeId"
                                  required
                                  class="dn-select"
                                >
                                  <option value="">Choose collaborator...</option>
                                  @for (c of overview.collaborators; track c.user_id) {
                                    <option [value]="c.user_id">
                                      {{ c.full_name }} · {{ c.active_images }} active / {{ c.pending_batches }} awaiting accept
                                    </option>
                                  }
                                </select>
                              </div>

                              <div>
                                <div class="flex items-center justify-between mb-1">
                                  <label class="dn-label !mb-0" for="pd-assign-count">Image Count</label>
                                  <div class="flex flex-wrap gap-1.5">
                                    @if (overview.unassigned_ready_count >= 10) {
                                      <button type="button" (click)="batchAssignCount = 10" class="dn-code hover:border-[var(--dn-accent)]">10</button>
                                    }
                                    @if (overview.unassigned_ready_count >= 25) {
                                      <button type="button" (click)="batchAssignCount = 25" class="dn-code hover:border-[var(--dn-accent)]">25</button>
                                    }
                                    @if (overview.unassigned_ready_count >= 2) {
                                      <button type="button" (click)="batchAssignCount = halfReady(overview.unassigned_ready_count)" class="dn-code hover:border-[var(--dn-accent)]">
                                        Half ({{ halfReady(overview.unassigned_ready_count) }})
                                      </button>
                                    }
                                    <button type="button" (click)="batchAssignCount = overview.unassigned_ready_count" class="dn-code hover:border-[var(--dn-accent)]">
                                      All ({{ overview.unassigned_ready_count }})
                                    </button>
                                  </div>
                                </div>
                                <input
                                  id="pd-assign-count"
                                  type="number"
                                  name="pdAssignCount"
                                  [(ngModel)]="batchAssignCount"
                                  [min]="1"
                                  [max]="overview.unassigned_ready_count"
                                  required
                                  class="dn-input font-mono"
                                />
                                <p class="dn-help-text mt-1">
                                  {{ Math.max(0, overview.unassigned_ready_count - (batchAssignCount || 0)) }} image(s) will remain unassigned.
                                </p>
                              </div>

                              <label class="block">
                                <span class="dn-label">Batch Note <span class="font-normal text-[var(--dn-text-subtle)]">(optional)</span></span>
                                <textarea
                                  name="pdAssignNotes"
                                  [(ngModel)]="batchAssignNotes"
                                  rows="2"
                                  placeholder="Instructions shown in collaborator's incoming batch popup..."
                                  class="dn-textarea"
                                ></textarea>
                              </label>

                              <button
                                type="submit"
                                [disabled]="assigningBatch() || !batchAssigneeId || !batchAssignCount || batchAssignCount < 1 || batchAssignCount > overview.unassigned_ready_count"
                                class="dn-btn dn-btn-primary w-full justify-center"
                              >
                                <mat-icon class="!text-[17px] !h-4 !w-4">send</mat-icon>
                                {{ assigningBatch() ? 'Assigning batch...' : 'Assign batch to collaborator' }}
                              </button>
                            </form>
                          }
                        </div>
                      </article>

                      <!-- Live Batch Status Tracker -->
                      <article class="dn-card lg:col-span-7">
                        <div class="dn-card-header flex-wrap gap-3">
                          <div>
                            <p class="dn-eyebrow">Batch Progress Tracker</p>
                            <h2 class="mt-1 text-base font-semibold tracking-tight">Assigned Batches &amp; Acceptance Status</h2>
                            <p class="dn-card-subtitle">Monitor whether collaborators accepted their batches and track completion.</p>
                          </div>
                          <button type="button" (click)="loadProjectAssignments(p.id)" class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs">
                            <mat-icon class="!text-[15px] !h-4 !w-4">refresh</mat-icon>
                            Refresh
                          </button>
                        </div>

                        <div class="dn-card-body space-y-3">
                          @if (overview.collaborators.length > 0) {
                            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              @for (c of overview.collaborators; track c.user_id) {
                                <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                                  <div class="min-w-0">
                                    <p class="font-semibold truncate">{{ c.full_name }}</p>
                                    <p class="text-[11px] text-[var(--dn-text-muted)] truncate">{{ c.email }}</p>
                                  </div>
                                  <div class="text-right shrink-0 font-mono text-[11px]">
                                    <span class="block text-indigo-600 dark:text-indigo-300">{{ c.active_images }} active</span>
                                    <span class="block text-[var(--dn-text-muted)]">{{ c.completed_images }} done · {{ c.pending_batches }} pending</span>
                                  </div>
                                </div>
                              }
                            </div>
                          }

                          @if (overview.batches.length === 0) {
                            <dn-empty-state
                              icon="assignment"
                              title="No batches assigned yet"
                              description="Assign approved unannotated images on the left to send a batch to a collaborator."
                            />
                          } @else {
                            <div class="space-y-3">
                              @for (batch of overview.batches; track batch.id) {
                                <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3.5 space-y-2.5">
                                  <div class="flex flex-wrap items-start justify-between gap-2">
                                    <div class="min-w-0">
                                      <div class="flex flex-wrap items-center gap-2">
                                        <span class="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-300">{{ batch.title }}</span>
                                        <span class="text-sm font-semibold">{{ batch.assignee_name }}</span>
                                        <dn-status-badge
                                          [label]="batchStatusLabel(batch.status)"
                                          [tone]="batchStatusTone(batch.status)"
                                        />
                                      </div>
                                      <p class="text-[11px] text-[var(--dn-text-muted)] mt-0.5">
                                        Assigned {{ batch.created_at | relativeTime }}
                                        @if (batch.accepted_at) { · Accepted {{ batch.accepted_at | relativeTime }} }
                                        @if (batch.completed_at) { · Completed {{ batch.completed_at | relativeTime }} }
                                      </p>
                                    </div>

                                    <div class="flex items-center gap-2">
                                      <span class="dn-chip font-mono !text-[11px]">{{ batch.item_count }} images</span>
                                      @if (batch.status === 'pending_acceptance' || batch.status === 'accepted') {
                                        <button
                                          type="button"
                                          (click)="recallProjectBatch(batch)"
                                          [disabled]="recallingBatchId() === batch.id"
                                          class="dn-btn dn-btn-danger !px-2.5 !py-1 !text-[11px]"
                                          title="Recall batch back to unassigned pool"
                                        >
                                          {{ recallingBatchId() === batch.id ? 'Recalling...' : 'Recall' }}
                                        </button>
                                      }
                                    </div>
                                  </div>

                                  @if (batch.notes) {
                                    <p class="text-xs text-[var(--dn-text-muted)] italic">“{{ batch.notes }}”</p>
                                  }

                                  <div class="space-y-1">
                                    <div class="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                                      @if (batch.approved_count > 0) {
                                        <div class="bg-emerald-500" [style.width.%]="(batch.approved_count / batch.item_count) * 100"></div>
                                      }
                                      @if (batch.pending_review_count > 0) {
                                        <div class="bg-indigo-500" [style.width.%]="(batch.pending_review_count / batch.item_count) * 100"></div>
                                      }
                                      @if (batch.in_annotation_count > 0) {
                                        <div class="bg-cyan-500" [style.width.%]="(batch.in_annotation_count / batch.item_count) * 100"></div>
                                      }
                                      @if (batch.changes_requested_count > 0) {
                                        <div class="bg-rose-500" [style.width.%]="(batch.changes_requested_count / batch.item_count) * 100"></div>
                                      }
                                    </div>
                                    <div class="flex flex-wrap gap-3 font-mono text-[10px] text-[var(--dn-text-muted)]">
                                      <span>{{ batch.unannotated_count }} unstarted</span>
                                      <span>{{ batch.in_annotation_count }} draft</span>
                                      <span>{{ batch.pending_review_count }} in QA</span>
                                      <span>{{ batch.changes_requested_count }} revisions</span>
                                      <span class="text-emerald-600 dark:text-emerald-300">{{ batch.approved_count }} approved</span>
                                    </div>
                                  </div>
                                </div>
                              }
                            </div>
                          }
                        </div>
                      </article>
                    </div>
                  } @else {
                    <dn-loading-skeleton [count]="2" />
                  }
                </section>
              }
            }

            @case ('data') {
              <section class="dn-slide-up dn-card">
                <div class="dn-card-header flex-col gap-4 lg:flex-row lg:items-center">
                  <div>
                    <p class="dn-eyebrow">Pipeline</p>
                    <h2 class="mt-1 text-base font-semibold tracking-tight">Project data</h2>
                    <p class="dn-card-subtitle">Track every image across review and annotation stages.</p>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    @for (tab of statusTabs; track tab.value) {
                      <button
                        type="button"
                        (click)="statusFilter.set(tab.value)"
                        class="dn-btn !px-2.5 !py-1.5 !text-xs"
                        [class.dn-btn-primary]="statusFilter() === tab.value"
                        [class.dn-btn-secondary]="statusFilter() !== tab.value"
                      >
                        {{ tab.label }}
                      </button>
                    }
                  </div>
                </div>

                <div class="dn-card-body">
                  @if (dataError()) {
                    <div class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300" role="alert">
                      <div class="flex items-center gap-2">
                        <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">error_outline</mat-icon>
                        <span>{{ dataError() }}</span>
                      </div>
                      <button type="button" (click)="loadProjectData(p.id)" class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs">
                        <mat-icon class="!text-[16px] !h-4 !w-4">refresh</mat-icon>
                        Retry
                      </button>
                    </div>
                  }

                  @if (filteredDataItems().length === 0 && !dataError()) {
                    <dn-empty-state
                      icon="image"
                      title="No data items in this view"
                      [description]="statusFilter() === 'all'
                        ? (canUploadToProject()
                          ? 'Upload images in the Add Data section to start the project pipeline.'
                          : 'No data items yet. Image upload is currently blocked for collaborators on this project.')
                        : 'No items match the selected pipeline stage. Try another filter.'"
                      [actionLabel]="statusFilter() === 'all' && canUploadToProject() ? 'Add project data' : ''"
                      (actionClick)="setSection('upload')"
                    />
                  } @else if (filteredDataItems().length > 0) {
                    <div class="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                      @for (item of filteredDataItems(); track item.id) {
                        <article class="dn-card dn-card-interactive overflow-hidden flex flex-col">
                          <div class="group relative h-24 sm:h-28 w-full overflow-hidden bg-slate-950">
                            <button
                              type="button"
                              (click)="inspectedDataItem.set(item)"
                              class="block h-full w-full text-left focus:outline-none"
                              title="Click to inspect full-size image"
                            >
                              <img
                                [src]="api.resolveAssetUrl(item.file_url)"
                                [alt]="item.file_name"
                                class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                loading="lazy"
                              />
                              <span class="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/0 opacity-0 transition-all group-hover:bg-slate-950/40 group-hover:opacity-100">
                                <mat-icon class="!text-[18px] !h-[18px] !w-[18px] text-white">zoom_in</mat-icon>
                              </span>
                            </button>
                            <button
                              type="button"
                              (click)="timelineItemId.set(item.id)"
                              class="hidden sm:inline-flex absolute left-1.5 top-1.5 z-10 items-center gap-0.5 rounded-full border border-white/15 bg-slate-900/85 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm transition-colors hover:bg-indigo-600"
                              title="View image timeline up to current stage"
                            >
                              <mat-icon class="!text-[12px] !h-3 !w-3">history</mat-icon>
                            </button>
                            <div class="pointer-events-none absolute right-1.5 top-1.5">
                              <dn-status-badge [label]="compactItemStatus(item.status)" [tone]="statusTone(item.status)" />
                            </div>
                          </div>

                          <div class="flex flex-1 flex-col gap-1.5 p-2.5">
                            <p class="truncate text-xs font-semibold text-[var(--dn-text)]" [title]="item.file_name">
                              {{ item.file_name }}
                            </p>
                            <p class="truncate text-[11px] text-[var(--dn-text-muted)]">
                              {{ item.width }}×{{ item.height }} · {{ item.uploaded_by_name }}
                            </p>

                            @if (item.assignment_batch_title || item.assigned_to_name) {
                              <span class="dn-code !text-[10px] truncate w-fit max-w-full">
                                {{ item.assignment_batch_title || 'Assigned' }}
                                @if (item.assigned_to_name) { · {{ item.assigned_to_name }} }
                              </span>
                            }
                            @if (item.annotation_review_note) {
                              <p class="truncate text-[10px] text-rose-600 dark:text-rose-400" [title]="item.annotation_review_note">
                                Note: {{ item.annotation_review_note }}
                              </p>
                            }

                            <div class="mt-auto flex items-center justify-between gap-1 pt-1.5">
                              <div class="flex items-center gap-1">
                                <button
                                  type="button"
                                  (click)="timelineItemId.set(item.id)"
                                  class="dn-btn dn-btn-secondary !px-1.5 !py-1 !text-[11px]"
                                  title="View lifecycle timeline"
                                  aria-label="View lifecycle timeline"
                                >
                                  <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
                                </button>
                                @if (canDeleteItem(item)) {
                                  <button
                                    type="button"
                                    (click)="deleteDataItem(item)"
                                    [disabled]="deletingItemId() === item.id"
                                    class="dn-btn dn-btn-danger !px-1.5 !py-1 !text-[11px]"
                                    title="Delete data item"
                                    aria-label="Delete data item"
                                  >
                                    <mat-icon class="!text-[14px] !h-3.5 !w-3.5">delete_outline</mat-icon>
                                  </button>
                                }
                              </div>
                              @if (canAnnotate(item)) {
                                <a [routerLink]="['/annotations', item.id]" class="dn-btn dn-btn-primary !px-2 !py-1 !text-[11px]">
                                  <mat-icon class="!text-[14px] !h-3.5 !w-3.5">draw</mat-icon>
                                  Annotate
                                </a>
                              } @else if (item.status === 'uploaded') {
                                <button
                                  type="button"
                                  (click)="submitSingleItemForReview(item)"
                                  [disabled]="submittingReview()"
                                  class="dn-btn dn-btn-primary !px-2 !py-1 !text-[11px]"
                                >
                                  <mat-icon class="!text-[14px] !h-3.5 !w-3.5">fact_check</mat-icon>
                                  Review
                                </button>
                              } @else {
                                <span class="dn-muted inline-flex items-center gap-0.5 text-[10px]">
                                  <mat-icon class="!text-[12px] !h-3 !w-3">lock</mat-icon>
                                  Locked
                                </span>
                              }
                            </div>
                          </div>
                        </article>
                      }
                    </div>
                  }
                </div>
              </section>
            }
          }
        }
      }

      <dn-modal
        [open]="deleteProjectModalOpen()"
        title="Delete project"
        subtitle="This permanently removes the project, classes, uploaded images, and annotations."
        (closed)="deleteProjectModalOpen.set(false)"
      >
        @if (project(); as p) {
          <div class="space-y-4">
            <p class="text-sm text-[var(--dn-text-muted)]">
              Delete <strong class="text-[var(--dn-text)]">{{ p.name }}</strong>?
            </p>
            <div class="flex justify-end gap-2">
              <button
                type="button"
                (click)="deleteProjectModalOpen.set(false)"
                [disabled]="deletingProject()"
                class="dn-btn dn-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                (click)="executeDeleteProject()"
                [disabled]="deletingProject()"
                class="dn-btn dn-btn-danger"
              >
                {{ deletingProject() ? 'Deleting...' : 'Delete project' }}
              </button>
            </div>
          </div>
        }
      </dn-modal>

      <dn-modal
        [open]="classModalOpen()"
        [title]="editingClass() ? 'Edit label class & reference examples' : 'Add label class'"
        [subtitle]="editingClass() ? 'Update class details, color, and visual reference examples for annotators.' : 'Create a new label class with annotation instructions and optional visual examples.'"
        (closed)="closeClassModal()"
      >
        <form (ngSubmit)="saveClass()" class="space-y-4">
          @if (classModalError()) {
            <div class="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300" role="alert">
              {{ classModalError() }}
            </div>
          }

          <div class="flex items-center justify-between rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-3.5 py-2.5">
            <span class="text-xs text-[var(--dn-text-muted)]">Overlay preview</span>
            <span class="dn-chip font-medium" [style.borderColor]="newClassColor" [style.color]="newClassColor">
              <span class="h-2 w-2 rounded-full" [style.backgroundColor]="newClassColor"></span>
              {{ newClassName.trim() || 'class_name' }}
            </span>
          </div>

          <label class="block">
            <span class="dn-label">Class name <span class="text-rose-500">*</span></span>
            <input
              type="text"
              name="modalClassName"
              [(ngModel)]="newClassName"
              required
              placeholder="e.g. pedestrian, scratch, broken_glass"
              class="dn-input"
            />
          </label>

          <label class="block">
            <span class="dn-label">
              Class Details &amp; Annotation Guide <span class="text-[var(--dn-text-subtle)] font-normal">(shown to collaborators)</span>
            </span>
            <textarea
              name="modalClassDescription"
              [(ngModel)]="newClassDescription"
              rows="3"
              placeholder="Explain what defines this class, inclusion/exclusion rules, and edge cases..."
              class="dn-textarea"
            ></textarea>
          </label>

          <div>
            <div class="flex items-center justify-between mb-2">
              <span class="dn-label !mb-0">Color</span>
              <label class="inline-flex items-center gap-1.5 cursor-pointer dn-code hover:border-[var(--dn-accent)]">
                <span class="h-3 w-3 rounded-sm" [style.backgroundColor]="newClassColor"></span>
                {{ newClassColor.toUpperCase() }}
                <input
                  type="color"
                  name="modalClassColor"
                  [(ngModel)]="newClassColor"
                  class="sr-only"
                  aria-label="Custom class color"
                />
              </label>
            </div>

            <div class="flex flex-wrap gap-2">
              @for (color of classColorPresets; track color) {
                <button
                  type="button"
                  (click)="selectClassColor(color)"
                  class="h-7 w-7 rounded-full border-2 transition-transform hover:scale-110"
                  [style.backgroundColor]="color"
                  [style.borderColor]="newClassColor.toLowerCase() === color.toLowerCase() ? 'var(--dn-text)' : 'transparent'"
                  [attr.aria-label]="'Use color ' + color"
                ></button>
              }
            </div>
          </div>

          <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3.5 space-y-3">
            <div>
              <p class="text-xs font-semibold">Reference Example Images</p>
              <p class="text-[11px] text-[var(--dn-text-muted)]">Upload example crops or screenshots showing how to label this class.</p>
            </div>

            @if (editingClass(); as curCls) {
              @if ((curCls.reference_images?.length ?? 0) > 0) {
                <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  @for (ref of curCls.reference_images ?? []; track ref.id) {
                    <div class="group relative overflow-hidden rounded-lg border border-[var(--dn-border)] bg-slate-950">
                      <img
                        [src]="api.resolveAssetUrl(ref.file_url)"
                        [alt]="ref.caption || curCls.name"
                        (click)="openPreviewImage(ref, curCls.name)"
                        class="h-20 w-full cursor-zoom-in object-cover"
                      />
                      <span class="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase" [class]="exampleTypeBadgeClass(ref.example_type)">
                        {{ exampleTypeShort(ref.example_type) }}
                      </span>
                      <button
                        type="button"
                        (click)="deleteClassImage(curCls.id, ref.id)"
                        class="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded bg-slate-950/80 text-rose-300 hover:bg-rose-600 hover:text-white"
                        title="Remove image"
                      >
                        <mat-icon class="!text-[14px] !h-3.5 !w-3.5">close</mat-icon>
                      </button>
                      @if (ref.caption) {
                        <p class="truncate bg-slate-950/85 px-1.5 py-1 text-[10px] text-slate-200">{{ ref.caption }}</p>
                      }
                    </div>
                  }
                </div>
              }
            }

            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select name="classRefType" [(ngModel)]="classRefType" class="dn-select !py-1.5 !text-xs">
                <option value="reference">Reference example</option>
                <option value="good">Do · Good annotation</option>
                <option value="avoid">Avoid · Common mistake</option>
              </select>
              <input
                type="text"
                name="classRefCaption"
                [(ngModel)]="classRefCaption"
                placeholder="Caption (optional)..."
                class="dn-input !py-1.5 !text-xs"
              />
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs !cursor-pointer">
                <mat-icon class="!text-[15px] !h-4 !w-4">add_photo_alternate</mat-icon>
                {{ classPendingFiles().length > 0 ? classPendingFiles().length + ' file(s) chosen' : 'Select reference images' }}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  (change)="onClassRefFilesSelected($event)"
                  class="sr-only"
                />
              </label>

              @if (editingClass() && classPendingFiles().length > 0) {
                <button
                  type="button"
                  (click)="uploadPendingClassImages()"
                  [disabled]="uploadingClassImages()"
                  class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
                >
                  {{ uploadingClassImages() ? 'Uploading...' : 'Upload selected' }}
                </button>
              }
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button type="button" (click)="closeClassModal()" [disabled]="addingClass()" class="dn-btn dn-btn-secondary">
              Cancel
            </button>
            <button type="submit" [disabled]="addingClass() || !newClassName.trim()" class="dn-btn dn-btn-primary">
              <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">{{ editingClass() ? 'check' : 'add' }}</mat-icon>
              {{ addingClass() ? 'Saving...' : editingClass() ? 'Save changes' : 'Add class' }}
            </button>
          </div>
        </form>
      </dn-modal>

      <!-- Annotation Guidelines & Reference Images Modal -->
      <dn-modal
        [open]="guidelinesModalOpen()"
        title="Annotation Guidelines & Reference Examples"
        subtitle="Write clear instructions and upload visual examples shown to collaborators in Project Overview."
        (closed)="closeGuidelinesModal()"
      >
        <div class="space-y-4">
          <label class="block">
            <span class="dn-label">Project Annotation Instructions</span>
            <textarea
              name="guidelinesText"
              [(ngModel)]="draftGuidelines"
              rows="5"
              placeholder="e.g., Draw tight boxes including occluded vehicle edges; label reflections only if part of actual damage..."
              class="dn-textarea"
            ></textarea>
          </label>

          <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3.5 space-y-3">
            <div>
              <p class="text-xs font-semibold">Upload Visual Guideline Examples</p>
              <p class="text-[11px] text-[var(--dn-text-muted)]">Upload annotated screenshots or Do/Don't examples for your team.</p>
            </div>

            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select name="guidelineImgKind" [(ngModel)]="guidelineImgKind" class="dn-select !py-1.5 !text-xs">
                <option value="reference">Reference example</option>
                <option value="good">Do · Correct labeling</option>
                <option value="avoid">Avoid · Incorrect labeling</option>
              </select>
              <input
                type="text"
                name="guidelineImgCaption"
                [(ngModel)]="guidelineImgCaption"
                placeholder="Caption / explanation..."
                class="dn-input !py-1.5 !text-xs"
              />
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs !cursor-pointer">
                <mat-icon class="!text-[15px] !h-4 !w-4">add_photo_alternate</mat-icon>
                {{ guidelinePendingFiles().length > 0 ? guidelinePendingFiles().length + ' image(s) ready' : 'Choose images' }}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  (change)="onGuidelineFilesSelected($event)"
                  class="sr-only"
                />
              </label>

              @if (guidelinePendingFiles().length > 0) {
                <button
                  type="button"
                  (click)="uploadGuidelineImages()"
                  [disabled]="uploadingGuidelineImages()"
                  class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">cloud_upload</mat-icon>
                  {{ uploadingGuidelineImages() ? 'Uploading...' : 'Upload now' }}
                </button>
              }
            </div>

            @if ((project()?.guideline_images?.length ?? 0) > 0) {
              <div class="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
                @for (img of project()?.guideline_images ?? []; track img.id) {
                  <div class="group relative overflow-hidden rounded-lg border border-[var(--dn-border)] bg-slate-950">
                    <img
                      [src]="api.resolveAssetUrl(img.file_url)"
                      [alt]="img.caption || img.file_name"
                      (click)="openPreviewImage(img, 'Project Guideline')"
                      class="h-20 w-full cursor-zoom-in object-cover"
                    />
                    <span class="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase" [class]="exampleTypeBadgeClass(img.example_type)">
                      {{ exampleTypeShort(img.example_type) }}
                    </span>
                    <button
                      type="button"
                      (click)="deleteGuidelineImage(img.id)"
                      class="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded bg-slate-950/80 text-rose-300 hover:bg-rose-600 hover:text-white"
                      title="Delete guideline image"
                    >
                      <mat-icon class="!text-[14px] !h-3.5 !w-3.5">close</mat-icon>
                    </button>
                  </div>
                }
              </div>
            }
          </div>

          <div class="flex items-center justify-end gap-2 pt-1">
            <button type="button" (click)="closeGuidelinesModal()" [disabled]="savingGuidelines()" class="dn-btn dn-btn-secondary">
              Close
            </button>
            <button type="button" (click)="saveGuidelines()" [disabled]="savingGuidelines()" class="dn-btn dn-btn-primary">
              <mat-icon class="!text-[16px] !h-4 !w-4">save</mat-icon>
              {{ savingGuidelines() ? 'Saving...' : 'Save guidelines' }}
            </button>
          </div>
        </div>
      </dn-modal>

      <!-- Full-size Reference Image Lightbox -->
      <dn-modal
        [open]="previewImage() !== null"
        [title]="previewImage()?.context || 'Reference Example'"
        [subtitle]="previewImage()?.image?.caption || previewImage()?.image?.file_name || ''"
        (closed)="previewImage.set(null)"
      >
        @if (previewImage(); as prev) {
          <div class="space-y-3">
            <div class="overflow-hidden rounded-xl border border-[var(--dn-border)] bg-slate-950">
              <img
                [src]="api.resolveAssetUrl(prev.image.file_url)"
                [alt]="prev.image.caption || prev.image.file_name"
                class="mx-auto max-h-[65vh] w-auto object-contain"
              />
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="rounded-full px-2.5 py-0.5 font-semibold uppercase" [class]="exampleTypeBadgeClass(prev.image.example_type)">
                {{ exampleTypeLabel(prev.image.example_type) }}
              </span>
              <span class="text-[var(--dn-text-muted)]">{{ prev.image.caption || prev.image.file_name }}</span>
            </div>
          </div>
        }
      </dn-modal>

      <dn-modal
        [open]="previewStagedEntry() !== null"
        size="xl"
        [title]="previewStagedEntry()?.file?.name || 'Staged Image Preview'"
        [subtitle]="previewStagedEntry() ? previewStagedEntry()!.width + '×' + previewStagedEntry()!.height + ' · Sharpness ' + previewStagedEntry()!.blurScore + ' · Luma ' + previewStagedEntry()!.brightness : ''"
        (closed)="previewStagedEntry.set(null)"
      >
        @if (previewStagedEntry(); as entry) {
          <div class="space-y-4">
            <div class="overflow-hidden rounded-xl border border-[var(--dn-border)] bg-slate-950 flex items-center justify-center">
              <img
                [src]="entry.previewUrl"
                [alt]="entry.file.name"
                class="max-h-[58vh] w-auto object-contain"
              />
            </div>

            @if (relativeFolderPath(entry.file); as relPath) {
              <p class="font-mono text-xs text-[var(--dn-text-muted)]">Folder path: {{ relPath }}</p>
            }

            @if (entry.flags.length > 0) {
              <div class="flex flex-wrap gap-2">
                @for (flag of entry.flags; track flag.code) {
                  <span
                    class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold"
                    [class.bg-rose-500/15]="flag.severity === 'error'"
                    [class.text-rose-700]="flag.severity === 'error'"
                    [class.dark:text-rose-300]="flag.severity === 'error'"
                    [class.bg-amber-500/15]="flag.severity !== 'error'"
                    [class.text-amber-800]="flag.severity !== 'error'"
                    [class.dark:text-amber-300]="flag.severity !== 'error'"
                  >
                    <mat-icon class="!text-[14px] !h-3.5 !w-3.5">
                      {{ flag.severity === 'error' ? 'error_outline' : 'warning_amber' }}
                    </mat-icon>
                    {{ flag.message }}
                  </span>
                }
              </div>
            }

            @if (entry.matches.length > 0) {
              <div class="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
                <p class="text-xs font-semibold text-amber-800 dark:text-amber-200">
                  Duplicate / Similarity Matches in Project ({{ entry.matches.length }})
                </p>
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  @for (match of entry.matches; track match.id) {
                    <div class="flex items-center gap-2.5 rounded-lg border border-[var(--dn-border)] bg-[var(--dn-surface)] p-2 text-xs">
                      <img
                        [src]="api.resolveAssetUrl(match.file_url)"
                        [alt]="match.file_name"
                        class="h-12 w-16 shrink-0 rounded object-cover bg-slate-950"
                      />
                      <div class="min-w-0 flex-1">
                        <p class="truncate font-semibold text-[var(--dn-text)]">{{ match.file_name }}</p>
                        <p class="text-[11px] text-[var(--dn-text-muted)]">
                          {{ match.match_type === 'exact' ? '100% Exact Duplicate' : match.similarity_percent + '% Perceptual Match' }} · {{ formatStatus(match.status) }}
                        </p>
                      </div>
                    </div>
                  }
                </div>
              </div>
            }

            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dn-border)] pt-3">
              <button
                type="button"
                (click)="removeScannedUpload(entry.uid); previewStagedEntry.set(null)"
                class="dn-btn dn-btn-danger !px-3 !py-1.5 !text-xs"
              >
                <mat-icon class="!text-[15px] !h-4 !w-4">delete_outline</mat-icon>
                Delete from queue
              </button>
              <button type="button" (click)="previewStagedEntry.set(null)" class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs">
                Close
              </button>
            </div>
          </div>
        }
      </dn-modal>

      <dn-modal
        [open]="inspectedDataItem() !== null"
        size="xl"
        [title]="inspectedDataItem()?.file_name || 'Data Item Preview'"
        [subtitle]="inspectedDataItem() ? inspectedDataItem()!.width + '×' + inspectedDataItem()!.height + ' · ' + inspectedDataItem()!.uploaded_by_name : ''"
        (closed)="inspectedDataItem.set(null)"
      >
        @if (inspectedDataItem(); as item) {
          <div class="space-y-3">
            <div class="overflow-hidden rounded-xl border border-[var(--dn-border)] bg-slate-950 flex items-center justify-center">
              <img
                [src]="api.resolveAssetUrl(item.file_url)"
                [alt]="item.file_name"
                class="max-h-[68vh] w-auto max-w-full object-contain"
              />
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <dn-status-badge [label]="formatStatus(item.status)" [tone]="statusTone(item.status)" />
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="timelineItemId.set(item.id)"
                  class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">history</mat-icon>
                  Timeline
                </button>
                @if (canAnnotate(item)) {
                  <a
                    [routerLink]="['/annotations', item.id]"
                    (click)="inspectedDataItem.set(null)"
                    class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs"
                  >
                    <mat-icon class="!text-[15px] !h-4 !w-4">draw</mat-icon>
                    Open in Studio
                  </a>
                }
              </div>
            </div>
          </div>
        }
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
export class ProjectDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly projectsService = inject(ProjectsService);
  private readonly contributionsService = inject(ContributionsService);
  protected readonly auth = inject(AuthService);
  protected readonly projectAccess = inject(ProjectAccessService);
  protected readonly api = inject(ApiClientService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  protected readonly loading = signal(true);
  protected readonly project = signal<Project | null>(null);
  protected readonly dataItems = signal<DataItem[]>([]);
  protected readonly availableUsers = signal<UserSummary[]>([]);
  protected readonly selectedFiles = signal<File[]>([]);
  protected readonly scannedUploads = signal<ScannedUploadEntry[]>([]);
  protected readonly selectedUploadUids = signal<Set<string>>(new Set());
  protected readonly scanningUploads = signal(false);
  protected readonly uploading = signal(false);
  protected readonly uploadProgressText = signal('');
  protected readonly previewStagedEntry = signal<ScannedUploadEntry | null>(null);
  protected readonly s3UploadRecords = signal<Array<{
    uid: string;
    fileName: string;
    previewUrl: string;
    entry: ScannedUploadEntry;
    status: 'queued' | 'uploading' | 'uploaded' | 'submitted' | 'failed';
    error?: string;
    uploadedItem?: DataItem;
  }>>([]);
  protected readonly selectedS3ReviewUids = signal<Set<string>>(new Set());
  protected readonly submittingReview = signal(false);
  protected readonly dragging = signal(false);
  protected readonly statusFilter = signal<string>('all');
  protected readonly activeSection = signal<ProjectSection>('overview');
  protected readonly bannerMessage = signal('');
  protected readonly bannerTone = signal<BannerTone>('info');
  protected readonly pageError = signal('');
  protected readonly dataError = signal('');
  protected readonly addingClass = signal(false);
  protected readonly classModalOpen = signal(false);
  protected readonly editingClass = signal<ProjectClass | null>(null);
  protected readonly classModalError = signal('');
  protected readonly grantingAccess = signal(false);
  protected readonly reviewingMemberId = signal<string | null>(null);
  protected readonly updatingUploadPermId = signal<string | null>(null);
  protected readonly togglingAllUpload = signal(false);
  protected readonly deletingItemId = signal<string | null>(null);
  protected readonly timelineItemId = signal<string | null>(null);
  protected readonly deleteProjectModalOpen = signal(false);
  protected readonly deletingProject = signal(false);
  protected readonly unlockingProject = signal(false);
  protected readonly unlockError = signal('');
  protected readonly classRadar = signal<ClassRadar | null>(null);
  protected readonly loadingRadar = signal(false);
  protected readonly guidelinesModalOpen = signal(false);
  protected readonly savingGuidelines = signal(false);
  protected readonly uploadingGuidelineImages = signal(false);
  protected readonly guidelinePendingFiles = signal<File[]>([]);
  protected readonly classPendingFiles = signal<File[]>([]);
  protected readonly uploadingClassImages = signal(false);
  protected readonly previewImage = signal<{ image: ProjectReferenceImage; context: string } | null>(null);
  protected readonly inspectedDataItem = signal<DataItem | null>(null);
  protected readonly assignmentOverview = signal<ProjectAssignmentOverview | null>(null);
  protected readonly assigningBatch = signal(false);
  protected readonly recallingBatchId = signal<string | null>(null);
  protected readonly updatingMode = signal(false);
  protected readonly Math = Math;

  protected inlineAccessCode = '';
  protected newClassName = '';
  protected newClassDescription = '';
  protected newClassColor = '#06b6d4';
  protected batchAssigneeId = '';
  protected batchAssignCount = 1;
  protected batchAssignNotes = '';
  protected classRefType: 'reference' | 'good' | 'avoid' = 'reference';
  protected classRefCaption = '';
  protected draftGuidelines = '';
  protected guidelineImgKind: 'reference' | 'good' | 'avoid' = 'reference';
  protected guidelineImgCaption = '';
  protected grantEmail = '';
  protected readonly classSearch = signal('');
  protected readonly ringCircumference = 2 * Math.PI * 22;

  protected readonly classColorPresets = [
    '#6366f1',
    '#06b6d4',
    '#10b981',
    '#f59e0b',
    '#ef4444',
    '#a855f7',
    '#ec4899',
    '#14b8a6',
  ];

  protected readonly statusTabs = [
    { label: 'All', value: 'all' },
    { label: 'Uploaded', value: 'uploaded' },
    { label: 'Data review', value: 'pending_data_review' },
    { label: 'Unannotated', value: 'unannotated' },
    { label: 'In annotation', value: 'in_annotation' },
    { label: 'Label review', value: 'pending_annotation_review' },
    { label: 'Approved', value: 'approved_for_dataset' },
  ];

  protected readonly isProjectAdmin = computed(() => this.auth.isAdmin());
  protected readonly canUploadToProject = computed(() => {
    const p = this.project();
    return this.isProjectAdmin() || p?.my_can_upload !== false;
  });
  protected readonly collaboratorCount = computed(
    () => this.project()?.members?.filter((m) => m.role !== 'admin').length ?? 0,
  );
  protected readonly uploadBlockedCount = computed(
    () => this.project()?.members?.filter((m) => m.role !== 'admin' && !m.can_upload).length ?? 0,
  );
  protected readonly allCollaboratorsUploadBlocked = computed(
    () => this.collaboratorCount() > 0 && this.uploadBlockedCount() === this.collaboratorCount(),
  );

  protected readonly sectionLinks = computed<ProjectSectionLink[]>(() => {
    const uploadBlocked = !this.canUploadToProject();
    const links: ProjectSectionLink[] = [
      { key: 'overview', label: 'Overview', icon: 'space_dashboard', hint: 'Project summary and quick actions' },
      { key: 'taxonomy', label: 'Label classes', icon: 'palette', hint: 'Define class names and distinct colors' },
      {
        key: 'upload',
        label: 'Add data',
        icon: uploadBlocked ? 'block' : 'cloud_upload',
        hint: uploadBlocked ? 'Data upload blocked by administrator' : 'Upload images for data review',
      },
      { key: 'assignments', label: 'Assignments', icon: 'assignment_ind', hint: 'Assign approved image batches to collaborators' },
      { key: 'access', label: 'Access', icon: 'group', hint: 'Manage collaborators and requests' },
      { key: 'data', label: 'Project data', icon: 'perm_media', hint: 'Track images across the pipeline' },
    ];
    return this.isProjectAdmin() ? links : links.filter((link) => link.key !== 'access' && link.key !== 'assignments');
  });

  protected readonly filteredClasses = computed(() => {
    const classes = this.project()?.classes ?? [];
    const q = this.classSearch().trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q) || c.color.toLowerCase().includes(q),
    );
  });

  protected readonly grantableCollaborators = computed(() => {
    const p = this.project();
    const approvedIds = new Set(
      (p?.members ?? []).filter((m) => m.status === 'approved').map((m) => m.user_id),
    );
    return this.availableUsers().filter(
      (u) => u.role === 'collaborator' && !approvedIds.has(u.id) && u.id !== p?.owner_id,
    );
  });

  protected readonly filteredDataItems = computed(() => {
    const f = this.statusFilter();
    return f === 'all' ? this.dataItems() : this.dataItems().filter((d) => d.status === f);
  });

  protected readonly pendingReviewCount = computed(
    () => this.dataItems().filter((item) => item.status === 'pending_data_review' || item.status === 'pending_annotation_review').length,
  );

  protected readonly cleanUploadCount = computed(
    () => this.scannedUploads().filter((entry) => !entry.hasWarnings).length,
  );

  protected readonly flaggedUploadCount = computed(
    () => this.scannedUploads().filter((entry) => entry.hasWarnings).length,
  );

  protected readonly selectedUploadCount = computed(() => {
    const selected = this.selectedUploadUids();
    return this.scannedUploads().filter((entry) => selected.has(entry.uid)).length;
  });

  protected readonly allScannedSelected = computed(() => {
    const list = this.scannedUploads();
    const selected = this.selectedUploadUids();
    return list.length > 0 && list.every((entry) => selected.has(entry.uid));
  });

  protected readonly someScannedSelected = computed(() => {
    const selected = this.selectedUploadUids();
    return this.scannedUploads().some((entry) => selected.has(entry.uid));
  });

  protected readonly uploadWizardStep = computed<'preview' | 'uploading' | 'complete'>(() => {
    const recs = this.s3UploadRecords();
    if (recs.length === 0) return 'preview';
    if (this.uploading() || recs.some((r) => r.status === 'queued' || r.status === 'uploading')) {
      return 'uploading';
    }
    return 'complete';
  });

  protected readonly s3CompletedCount = computed(
    () => this.s3UploadRecords().filter((r) => r.status === 'uploaded' || r.status === 'submitted').length,
  );

  protected readonly s3FailedCount = computed(
    () => this.s3UploadRecords().filter((r) => r.status === 'failed').length,
  );

  protected readonly s3ReadyForReviewCount = computed(
    () => this.s3UploadRecords().filter((r) => r.status === 'uploaded').length,
  );

  protected readonly s3SubmittedCount = computed(
    () => this.s3UploadRecords().filter((r) => r.status === 'submitted').length,
  );

  protected readonly s3UploadProgressPercent = computed(() => {
    const total = this.s3UploadRecords().length;
    if (total === 0) return 0;
    const finished = this.s3UploadRecords().filter(
      (r) => r.status === 'uploaded' || r.status === 'submitted' || r.status === 'failed',
    ).length;
    return Math.round((finished / total) * 100);
  });

  protected readonly selectedS3ReviewCount = computed(() => {
    const selected = this.selectedS3ReviewUids();
    return this.s3UploadRecords().filter((r) => r.status === 'uploaded' && selected.has(r.uid)).length;
  });

  protected readonly allS3ReadySelectedForReview = computed(() => {
    const ready = this.s3UploadRecords().filter((r) => r.status === 'uploaded');
    const selected = this.selectedS3ReviewUids();
    return ready.length > 0 && ready.every((r) => selected.has(r.uid));
  });

  protected readonly accessCount = computed(() => this.project()?.members?.length ?? 0);

  constructor() {
    this.route.queryParamMap
      .pipe(
        map((params) => params.get('section')),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((section) => {
        if (section && this.isValidSection(section)) {
          this.activeSection.set(section);
        }
      });
  }

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    if (!id) {
      this.pageError.set('Project ID is missing.');
      this.loading.set(false);
      return;
    }
    this.loadAll(id);
  }

  protected setSection(section: ProjectSection): void {
    if ((section === 'access' || section === 'assignments') && !this.isProjectAdmin()) {
      return;
    }
    this.activeSection.set(section);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { section },
      queryParamsHandling: 'merge',
    });
  }

  protected sectionCount(section: ProjectSection): number {
    switch (section) {
      case 'taxonomy':
        return this.project()?.classes.length ?? 0;
      case 'upload':
        return this.selectedFiles().length;
      case 'assignments':
        return this.assignmentOverview()?.unassigned_ready_count ?? 0;
      case 'access':
        return this.pendingMemberCount();
      case 'data':
        return this.dataItems().length;
      default:
        return 0;
    }
  }

  protected selectClassColor(color: string): void {
    this.newClassColor = color;
  }

  protected copyColor(hex: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(hex.toUpperCase());
      this.toast.success(`Copied ${hex.toUpperCase()}`);
    }
  }

  protected pendingMemberCount(): number {
    return this.project()?.members?.filter((member) => member.status === 'pending').length ?? 0;
  }

  protected approvedMemberCount(): number {
    return this.project()?.members?.filter((member) => member.status === 'approved').length ?? 0;
  }

  private loadAll(projectId: string): void {
    this.loading.set(true);
    this.pageError.set('');
    this.projectsService.getProject(projectId).subscribe({
      next: (proj) => {
        this.project.set(proj);
        this.loading.set(false);
        if ((this.activeSection() === 'access' || this.activeSection() === 'assignments') && !this.auth.isAdmin() && proj.my_project_role !== 'admin') {
          this.activeSection.set('overview');
        }
        if ((proj.my_access_status === 'approved' && !this.projectAccess.needsCodeUnlock(proj)) || this.auth.isAdmin()) {
          this.loadProjectData(proj.id);
          this.loadClassRadar(proj.id);
        }
        if (this.auth.isAdmin()) {
          this.loadProjectAssignments(proj.id);
          this.projectsService.listUsers().subscribe({
            next: (users) => this.availableUsers.set(users),
            error: () => undefined,
          });
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.pageError.set(err?.error?.message || 'The project could not be loaded. Check your connection and try again.');
      },
    });
  }

  protected loadProjectData(projectId: string): void {
    this.dataError.set('');
    this.contributionsService.listProjectData(projectId).subscribe({
      next: (items) => this.dataItems.set(items),
      error: (err) => {
        this.dataError.set(err?.error?.message || 'Project data could not be loaded.');
      },
    });
  }

  protected requestAccess(): void {
    const p = this.project();
    if (!p) return;
    this.clearBanner();
    this.projectsService.requestAccess(p.id).subscribe({
      next: () => {
        this.project.update((cur) => (cur ? { ...cur, my_access_status: 'pending' } : cur));
        this.setBanner('Access request sent to the project administrator.', 'success');
        this.toast.success('Access request submitted.');
      },
      error: (err) => {
        this.setBanner(err?.error?.message || 'Access request could not be submitted.', 'danger');
        this.toast.error('Access request failed.');
      },
    });
  }

  protected openAddClassModal(): void {
    this.editingClass.set(null);
    this.classModalError.set('');
    this.newClassName = '';
    this.newClassDescription = '';
    this.classPendingFiles.set([]);
    this.classRefType = 'reference';
    this.classRefCaption = '';
    const count = this.project()?.classes.length ?? 0;
    this.newClassColor = this.classColorPresets[count % this.classColorPresets.length];
    this.classModalOpen.set(true);
  }

  protected openEditClassModal(cls: ProjectClass): void {
    this.editingClass.set(cls);
    this.classModalError.set('');
    this.newClassName = cls.name;
    this.newClassDescription = cls.description || '';
    this.newClassColor = cls.color || '#06b6d4';
    this.classPendingFiles.set([]);
    this.classRefType = 'reference';
    this.classRefCaption = '';
    this.classModalOpen.set(true);
  }

  protected closeClassModal(): void {
    if (this.addingClass() || this.uploadingClassImages()) return;
    this.classModalOpen.set(false);
    this.editingClass.set(null);
    this.classPendingFiles.set([]);
    this.classModalError.set('');
  }

  protected saveClass(): void {
    const p = this.project();
    const name = this.newClassName.trim();
    if (!p || !name) return;
    const editing = this.editingClass();
    this.addingClass.set(true);
    this.classModalError.set('');
    this.clearBanner();

    const payload = {
      name,
      color: this.newClassColor,
      description: this.newClassDescription.trim(),
    };

    if (editing) {
      this.projectsService.updateClass(p.id, editing.id, payload).subscribe({
        next: (updated) => {
          const pending = this.classPendingFiles();
          if (pending.length > 0) {
            this.projectsService.uploadClassImages(p.id, updated.id, pending, this.classRefType, this.classRefCaption).subscribe({
              next: (imgs) => {
                const merged: ProjectClass = { ...updated, reference_images: [...(updated.reference_images ?? []), ...imgs] };
                this.finishClassSave(merged, true);
              },
              error: () => {
                this.finishClassSave(updated, true);
                this.toast.error('Class saved, but reference image upload failed.');
              },
            });
          } else {
            this.finishClassSave(updated, true);
          }
        },
        error: (err) => {
          this.addingClass.set(false);
          this.classModalError.set(err?.error?.message || 'Failed to update class.');
        },
      });
      return;
    }

    this.projectsService.addClass(p.id, payload).subscribe({
      next: (created) => {
        const pending = this.classPendingFiles();
        if (pending.length > 0) {
          this.projectsService.uploadClassImages(p.id, created.id, pending, this.classRefType, this.classRefCaption).subscribe({
            next: (imgs) => {
              this.finishClassSave({ ...created, reference_images: imgs }, false);
            },
            error: () => {
              this.finishClassSave(created, false);
              this.toast.error('Class created, but reference image upload failed.');
            },
          });
        } else {
          this.finishClassSave(created, false);
        }
      },
      error: (err) => {
        this.addingClass.set(false);
        this.classModalError.set(err?.error?.message || 'Failed to add class.');
      },
    });
  }

  private finishClassSave(cls: ProjectClass, isEdit: boolean): void {
    this.addingClass.set(false);
    this.classModalOpen.set(false);
    this.editingClass.set(null);
    this.classPendingFiles.set([]);
    this.newClassName = '';
    this.newClassDescription = '';
    this.classRefCaption = '';
    this.project.update((cur) => {
      if (!cur) return cur;
      const classes = isEdit
        ? cur.classes.map((c) => (c.id === cls.id ? cls : c))
        : [...cur.classes, cls];
      return { ...cur, classes };
    });
    const verb = isEdit ? 'updated' : 'added';
    this.setBanner(`Class "${cls.name}" ${verb}.`, 'success');
    this.toast.success(`Class "${cls.name}" ${verb}.`);
    const pid = this.project()?.id;
    if (pid) this.loadClassRadar(pid);
  }

  protected onClassRefFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.classPendingFiles.set(input.files ? Array.from(input.files) : []);
  }

  protected uploadPendingClassImages(): void {
    const p = this.project();
    const editing = this.editingClass();
    const files = this.classPendingFiles();
    if (!p || !editing || files.length === 0) return;

    this.uploadingClassImages.set(true);
    this.projectsService.uploadClassImages(p.id, editing.id, files, this.classRefType, this.classRefCaption).subscribe({
      next: (imgs) => {
        this.uploadingClassImages.set(false);
        this.classPendingFiles.set([]);
        this.classRefCaption = '';
        const mergedRefs = [...(editing.reference_images ?? []), ...imgs];
        const updatedClass: ProjectClass = { ...editing, reference_images: mergedRefs };
        this.editingClass.set(updatedClass);
        this.project.update((cur) =>
          cur ? { ...cur, classes: cur.classes.map((c) => (c.id === editing.id ? updatedClass : c)) } : cur,
        );
        this.toast.success(`Uploaded ${imgs.length} reference image${imgs.length === 1 ? '' : 's'}.`);
      },
      error: (err) => {
        this.uploadingClassImages.set(false);
        this.classModalError.set(err?.error?.message || 'Failed to upload class reference images.');
      },
    });
  }

  protected deleteClassImage(classId: string, imageId: string): void {
    const p = this.project();
    if (!p) return;
    this.projectsService.deleteClassImage(p.id, classId, imageId).subscribe({
      next: () => {
        const curEditing = this.editingClass();
        if (curEditing && curEditing.id === classId) {
          this.editingClass.set({
            ...curEditing,
            reference_images: (curEditing.reference_images ?? []).filter((x) => x.id !== imageId),
          });
        }
        this.project.update((cur) =>
          cur
            ? {
                ...cur,
                classes: cur.classes.map((c) =>
                  c.id === classId
                    ? { ...c, reference_images: (c.reference_images ?? []).filter((x) => x.id !== imageId) }
                    : c,
                ),
              }
            : cur,
        );
        this.toast.success('Reference image removed.');
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Could not remove reference image.');
      },
    });
  }

  protected openGuidelinesModal(): void {
    const p = this.project();
    if (!p) return;
    this.draftGuidelines = p.guidelines || '';
    this.guidelinePendingFiles.set([]);
    this.guidelineImgKind = 'reference';
    this.guidelineImgCaption = '';
    this.guidelinesModalOpen.set(true);
  }

  protected closeGuidelinesModal(): void {
    if (this.savingGuidelines() || this.uploadingGuidelineImages()) return;
    this.guidelinesModalOpen.set(false);
  }

  protected saveGuidelines(): void {
    const p = this.project();
    if (!p) return;
    this.savingGuidelines.set(true);
    this.projectsService.updateGuidelines(p.id, this.draftGuidelines).subscribe({
      next: (updated) => {
        this.savingGuidelines.set(false);
        this.guidelinesModalOpen.set(false);
        this.project.set(updated);
        this.setBanner('Annotation guidelines updated.', 'success');
        this.toast.success('Annotation guidelines saved.');
      },
      error: (err) => {
        this.savingGuidelines.set(false);
        this.toast.error(err?.error?.message || 'Failed to save guidelines.');
      },
    });
  }

  protected onGuidelineFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.guidelinePendingFiles.set(input.files ? Array.from(input.files) : []);
  }

  protected uploadGuidelineImages(): void {
    const p = this.project();
    const files = this.guidelinePendingFiles();
    if (!p || files.length === 0) return;

    this.uploadingGuidelineImages.set(true);
    this.projectsService.uploadGuidelineImages(p.id, files, this.guidelineImgKind, this.guidelineImgCaption).subscribe({
      next: (imgs) => {
        this.uploadingGuidelineImages.set(false);
        this.guidelinePendingFiles.set([]);
        this.guidelineImgCaption = '';
        this.project.update((cur) =>
          cur ? { ...cur, guideline_images: [...(cur.guideline_images ?? []), ...imgs] } : cur,
        );
        this.toast.success(`Uploaded ${imgs.length} guideline image${imgs.length === 1 ? '' : 's'}.`);
      },
      error: (err) => {
        this.uploadingGuidelineImages.set(false);
        this.toast.error(err?.error?.message || 'Failed to upload guideline images.');
      },
    });
  }

  protected deleteGuidelineImage(imageId: string): void {
    const p = this.project();
    if (!p) return;
    this.projectsService.deleteGuidelineImage(p.id, imageId).subscribe({
      next: () => {
        this.project.update((cur) =>
          cur ? { ...cur, guideline_images: (cur.guideline_images ?? []).filter((x) => x.id !== imageId) } : cur,
        );
        this.toast.success('Guideline image deleted.');
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Failed to delete guideline image.');
      },
    });
  }

  protected openPreviewImage(image: ProjectReferenceImage, context: string): void {
    this.previewImage.set({ image, context });
  }

  protected loadClassRadar(projectId: string): void {
    this.loadingRadar.set(true);
    this.projectsService.getClassRadar(projectId).subscribe({
      next: (radar) => {
        this.classRadar.set(radar);
        this.loadingRadar.set(false);
      },
      error: () => {
        this.loadingRadar.set(false);
      },
    });
  }

  protected deleteClass(classId: string): void {
    const p = this.project();
    if (!p) return;
    const cls = p.classes.find((c) => c.id === classId);
    this.confirmDialog.confirm(
      {
        title: `Delete label class "${cls?.name || 'class'}"?`,
        message: 'This removes the label class from this project schema (classes already used by annotations are protected).',
        confirmLabel: 'Delete class',
      },
      () => {
        this.clearBanner();
        this.projectsService.deleteClass(p.id, classId).subscribe({
          next: () => {
            this.project.update((cur) =>
              cur ? { ...cur, classes: cur.classes.filter((c) => c.id !== classId) } : cur,
            );
            this.setBanner('Class removed.', 'success');
            this.toast.success('Class removed.');
          },
          error: (err) => {
            this.setBanner(err?.error?.message || 'Failed to remove class.', 'danger');
            this.toast.error('Could not remove class.');
          },
        });
      },
    );
  }

  protected grantAccess(): void {
    const p = this.project();
    const email = this.grantEmail.trim();
    if (!p || !email) return;
    this.grantingAccess.set(true);
    this.clearBanner();
    this.projectsService.grantAccess(p.id, { email, role: 'collaborator' }).subscribe({
      next: (member) => {
        this.grantingAccess.set(false);
        this.grantEmail = '';
        const codeHint = member.access_code ? ` Permanent 4-digit access code: ${member.access_code}.` : '';
        this.setBanner(`Collaborator access granted.${codeHint}`, 'success');
        this.toast.success(member.access_code ? `Access granted (Code: ${member.access_code})` : 'Collaborator access granted.');
        this.loadAll(p.id);
      },
      error: (err) => {
        this.grantingAccess.set(false);
        const message = err?.error?.message || 'Could not grant access.';
        this.setBanner(message, 'danger');
        this.toast.error('Could not grant access.');
      },
    });
  }

  protected toggleMemberUploadPermission(member: ProjectMember): void {
    const p = this.project();
    if (!p || member.role === 'admin') return;
    const nextCanUpload = !member.can_upload;
    this.updatingUploadPermId.set(member.id);
    this.clearBanner();
    this.projectsService.setMemberUploadPermission(p.id, member.id, nextCanUpload).subscribe({
      next: (updated) => {
        this.updatingUploadPermId.set(null);
        this.project.update((cur) =>
          cur
            ? {
                ...cur,
                members: (cur.members ?? []).map((m) => (m.id === updated.id ? { ...m, can_upload: updated.can_upload } : m)),
              }
            : cur,
        );
        const msg = updated.can_upload
          ? `Data upload allowed for ${member.full_name}.`
          : `Data upload blocked for ${member.full_name}.`;
        this.setBanner(msg, updated.can_upload ? 'success' : 'info');
        this.toast.success(msg);
      },
      error: (err) => {
        this.updatingUploadPermId.set(null);
        this.setBanner(err?.error?.message || 'Could not update collaborator upload permission.', 'danger');
        this.toast.error('Could not update upload permission.');
      },
    });
  }

  protected setAllCollaboratorsUpload(canUpload: boolean): void {
    const p = this.project();
    if (!p) return;
    const runUpdate = (): void => {
      this.togglingAllUpload.set(true);
      this.clearBanner();
      this.projectsService.setAllCollaboratorsUpload(p.id, canUpload).subscribe({
        next: (updatedProject) => {
          this.togglingAllUpload.set(false);
          this.project.set(updatedProject);
          const msg = canUpload
            ? 'Data upload allowed for all project collaborators.'
            : 'Data upload blocked for all project collaborators.';
          this.setBanner(msg, canUpload ? 'success' : 'info');
          this.toast.success(msg);
        },
        error: (err) => {
          this.togglingAllUpload.set(false);
          this.setBanner(err?.error?.message || 'Could not update collaborator upload permissions.', 'danger');
          this.toast.error('Could not update collaborator upload permissions.');
        },
      });
    };

    if (!canUpload) {
      this.confirmDialog.confirm(
        {
          title: 'Block collaborator data uploads?',
          message: `Prevent all collaborators in "${p.name}" from uploading new images? They will still be able to annotate assigned work.`,
          confirmLabel: 'Block all uploads',
        },
        runUpdate,
      );
      return;
    }
    runUpdate();
  }

  protected reviewMember(memberId: string, status: 'approved' | 'rejected'): void {
    const p = this.project();
    if (!p) return;
    this.reviewingMemberId.set(memberId);
    this.clearBanner();
    this.projectsService.reviewMember(p.id, memberId, status).subscribe({
      next: (member) => {
        this.reviewingMemberId.set(null);
        const codeHint = status === 'approved' && member.access_code ? ` Permanent 4-digit access code: ${member.access_code}.` : '';
        this.setBanner(`Membership ${status}.${codeHint}`, status === 'approved' ? 'success' : 'info');
        this.toast.success(
          status === 'approved' && member.access_code
            ? `Approved (Code: ${member.access_code})`
            : `Membership ${status}.`,
        );
        this.loadAll(p.id);
      },
      error: (err) => {
        this.reviewingMemberId.set(null);
        this.setBanner(err?.error?.message || 'Could not update membership.', 'danger');
        this.toast.error('Could not update membership.');
      },
    });
  }

  protected copyAccessCode(code: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      this.toast.success(`Copied 4-digit code ${code}`);
    }
  }

  protected submitInlineAccessCode(): void {
    const p = this.project();
    if (!p) return;
    const code = this.inlineAccessCode.trim();
    if (!/^\d{4}$/.test(code)) {
      this.unlockError.set('Please enter a valid 4-digit numeric access code.');
      return;
    }
    this.unlockError.set('');
    this.unlockingProject.set(true);
    this.projectsService.verifyAccessCode(p.id, code).subscribe({
      next: (res) => {
        this.unlockingProject.set(false);
        this.inlineAccessCode = '';
        this.projectAccess.storeUnlock(p.id, res.unlock_token);
        this.toast.success(`Unlocked ${p.name}`);
        this.loadProjectData(p.id);
        this.loadClassRadar(p.id);
      },
      error: (err) => {
        this.unlockingProject.set(false);
        this.unlockError.set(err?.error?.message || 'Invalid 4-digit project access code.');
      },
    });
  }

  protected removeMember(memberId: string): void {
    const p = this.project();
    if (!p) return;
    const member = p.members?.find((m) => m.id === memberId);
    this.confirmDialog.confirm(
      {
        title: 'Remove collaborator?',
        message: `Revoke ${member?.full_name || 'this collaborator'}'s access to "${p.name}"?`,
        confirmLabel: 'Remove collaborator',
      },
      () => {
        this.reviewingMemberId.set(memberId);
        this.clearBanner();
        this.projectsService.removeMember(p.id, memberId).subscribe({
          next: () => {
            this.reviewingMemberId.set(null);
            this.setBanner('Collaborator removed from project.', 'success');
            this.toast.success('Collaborator removed.');
            this.loadAll(p.id);
          },
          error: (err) => {
            this.reviewingMemberId.set(null);
            this.setBanner(err?.error?.message || 'Could not remove collaborator.', 'danger');
            this.toast.error('Could not remove collaborator.');
          },
        });
      },
    );
  }

  protected canDeleteItem(item: DataItem): boolean {
    const user = this.auth.currentUser();
    return Boolean(this.isProjectAdmin() || (user && item.uploaded_by_id === user.id && item.status !== 'approved_for_dataset'));
  }

  protected deleteDataItem(item: DataItem): void {
    if (this.deletingItemId()) return;
    this.confirmDialog.confirm(
      {
        title: 'Delete image permanently?',
        message: `Are you sure you want to permanently delete "${item.file_name}" and its annotations from this project?`,
        confirmLabel: 'Delete image',
      },
      () => {
        this.deletingItemId.set(item.id);
        this.clearBanner();
        this.contributionsService.deleteDataItem(item.id).subscribe({
          next: () => {
            this.deletingItemId.set(null);
            this.dataItems.update((prev) => prev.filter((x) => x.id !== item.id));
            this.setBanner(`"${item.file_name}" deleted.`, 'success');
            this.toast.success('Data item deleted.');
          },
          error: (err) => {
            this.deletingItemId.set(null);
            this.setBanner(err?.error?.message || 'Could not delete data item.', 'danger');
            this.toast.error('Delete failed.');
          },
        });
      },
    );
  }

  protected executeDeleteProject(): void {
    const p = this.project();
    if (!p || this.deletingProject()) return;
    this.deletingProject.set(true);
    this.projectsService.deleteProject(p.id).subscribe({
      next: () => {
        this.deletingProject.set(false);
        this.deleteProjectModalOpen.set(false);
        this.toast.success(`Project "${p.name}" deleted.`);
        void this.router.navigate(['/projects']);
      },
      error: (err) => {
        this.deletingProject.set(false);
        this.deleteProjectModalOpen.set(false);
        this.setBanner(err?.error?.message || 'Could not delete project.', 'danger');
        this.toast.error('Project deletion failed.');
      },
    });
  }

  protected onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    input.value = '';
    this.handlePickedFiles(files, false);
  }

  protected onFolderSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    input.value = '';
    this.handlePickedFiles(files, true);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDragLeave(): void {
    this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    void this.handleDropTransfer(event.dataTransfer);
  }

  private async handleDropTransfer(dataTransfer: DataTransfer | null): Promise<void> {
    if (!dataTransfer) return;
    const extracted = await this.collectDroppedFiles(dataTransfer);
    this.handlePickedFiles(extracted, true);
  }

  private handlePickedFiles(rawFiles: File[], fromFolder: boolean): void {
    const validImages = rawFiles.filter((f) => this.isSupportedImageFile(f));
    const skipped = rawFiles.length - validImages.length;
    if (skipped > 0) {
      this.toast.info(
        `Queued ${validImages.length} image(s); skipped ${skipped} non-image file(s)${fromFolder ? ' in folder' : ''}.`,
      );
    }
    if (validImages.length === 0 && rawFiles.length > 0) {
      this.setBanner('No supported image files (PNG, JPG, JPEG, GIF, WEBP) found in selection.', 'danger');
      return;
    }
    void this.runGatekeeperScan(validImages);
  }

  private isSupportedImageFile(file: File): boolean {
    if (file.type.startsWith('image/')) return true;
    const name = file.name.toLowerCase();
    return ['.png', '.jpg', '.jpeg', '.gif', '.webp'].some((ext) => name.endsWith(ext));
  }

  private async collectDroppedFiles(dataTransfer: DataTransfer): Promise<File[]> {
    const items = Array.from(dataTransfer.items ?? []);
    const entries = items
      .map((item) => (item as DataTransferItem & { webkitGetAsEntry?: () => FileSystemEntry | null }).webkitGetAsEntry?.())
      .filter((entry): entry is FileSystemEntry => entry !== null && entry !== undefined);

    if (entries.length === 0) {
      return Array.from(dataTransfer.files ?? []);
    }

    const collected: File[] = [];
    for (const entry of entries) {
      await this.traverseFileEntry(entry, collected);
    }
    return collected;
  }

  private async traverseFileEntry(entry: FileSystemEntry, out: File[]): Promise<void> {
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      const file = await new Promise<File | null>((resolve) => {
        fileEntry.file(
          (f) => {
            const rel = entry.fullPath?.replace(/^\/+/, '');
            if (rel && !(f as File & { webkitRelativePath?: string }).webkitRelativePath) {
              try {
                Object.defineProperty(f, 'webkitRelativePath', { value: rel, configurable: true });
              } catch {
                // ignore if read-only in strict browser environments
              }
            }
            resolve(f);
          },
          () => resolve(null),
        );
      });
      if (file) out.push(file);
      return;
    }

    if (entry.isDirectory) {
      const dirEntry = entry as FileSystemDirectoryEntry;
      const reader = dirEntry.createReader();
      let batch: FileSystemEntry[] = [];
      do {
        batch = await new Promise<FileSystemEntry[]>((resolve) => {
          reader.readEntries(
            (res) => resolve(res),
            () => resolve([]),
          );
        });
        for (const child of batch) {
          await this.traverseFileEntry(child, out);
        }
      } while (batch.length > 0);
    }
  }

  protected relativeFolderPath(file: File): string {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
    if (!rel) return '';
    const idx = rel.lastIndexOf('/');
    return idx > 0 ? rel.slice(0, idx) : '';
  }

  protected isUploadSelected(uid: string): boolean {
    return this.selectedUploadUids().has(uid);
  }

  protected toggleUploadSelection(uid: string): void {
    this.selectedUploadUids.update((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) {
        next.delete(uid);
      } else {
        next.add(uid);
      }
      return next;
    });
  }

  protected toggleSelectAllUploads(): void {
    const list = this.scannedUploads();
    if (this.allScannedSelected()) {
      this.selectedUploadUids.set(new Set());
    } else {
      this.selectedUploadUids.set(new Set(list.map((entry) => entry.uid)));
    }
  }

  protected selectCleanUploads(): void {
    const clean = this.scannedUploads().filter((entry) => !entry.hasWarnings);
    this.selectedUploadUids.set(new Set(clean.map((entry) => entry.uid)));
  }

  private async runGatekeeperScan(files: File[]): Promise<void> {
    this.resetS3RecordsOnly();
    this.revokePreviewUrls(this.scannedUploads());
    this.selectedFiles.set(files);
    this.selectedUploadUids.set(new Set());
    if (files.length === 0) {
      this.scannedUploads.set([]);
      return;
    }

    const p = this.project();
    this.scanningUploads.set(true);
    let existingFingerprints: Awaited<ReturnType<typeof this.contributionsService.listProjectFingerprints>> extends import('rxjs').Observable<infer T> ? T : never = [];
    if (p) {
      existingFingerprints = await new Promise((resolve) => {
        this.contributionsService.listProjectFingerprints(p.id).subscribe({
          next: (fps) => resolve(fps),
          error: () => resolve([]),
        });
      });
    }

    try {
      const scanned = await inspectUploadBatch(files, existingFingerprints);
      this.scannedUploads.set(scanned);
      this.selectedUploadUids.set(new Set(scanned.map((entry) => entry.uid)));
    } finally {
      this.scanningUploads.set(false);
    }
  }

  protected removeScannedUpload(uid: string): void {
    const cur = this.scannedUploads();
    const target = cur.find((x) => x.uid === uid);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    const next = cur.filter((x) => x.uid !== uid);
    this.scannedUploads.set(next);
    this.selectedFiles.set(next.map((x) => x.file));
    this.selectedUploadUids.update((prev) => {
      const copy = new Set(prev);
      copy.delete(uid);
      return copy;
    });
  }

  protected dropSelectedUploads(): void {
    const selected = this.selectedUploadUids();
    if (selected.size === 0) return;
    const cur = this.scannedUploads();
    const dropped = cur.filter((x) => selected.has(x.uid));
    this.revokePreviewUrls(dropped);
    const kept = cur.filter((x) => !selected.has(x.uid));
    this.scannedUploads.set(kept);
    this.selectedFiles.set(kept.map((x) => x.file));
    this.selectedUploadUids.set(new Set());
    if (dropped.length > 0) {
      this.toast.info(`Removed ${dropped.length} selected image(s) from queue.`);
    }
  }

  protected dropFlaggedUploads(): void {
    const cur = this.scannedUploads();
    const dropped = cur.filter((x) => x.hasWarnings);
    this.revokePreviewUrls(dropped);
    const kept = cur.filter((x) => !x.hasWarnings);
    this.scannedUploads.set(kept);
    this.selectedFiles.set(kept.map((x) => x.file));
    this.selectedUploadUids.update((prev) => {
      const next = new Set<string>();
      for (const entry of kept) {
        if (prev.has(entry.uid)) next.add(entry.uid);
      }
      return next;
    });
    if (dropped.length > 0) {
      this.toast.info(`Dropped ${dropped.length} flagged image${dropped.length === 1 ? '' : 's'}.`);
    }
  }

  protected clearSelectedFiles(): void {
    this.revokePreviewUrls(this.scannedUploads());
    this.scannedUploads.set([]);
    this.selectedFiles.set([]);
    this.selectedUploadUids.set(new Set());
  }

  protected resetUploadSession(): void {
    this.clearSelectedFiles();
    this.resetS3RecordsOnly();
    this.clearBanner();
  }

  private resetS3RecordsOnly(): void {
    for (const rec of this.s3UploadRecords()) {
      if (rec.previewUrl) {
        URL.revokeObjectURL(rec.previewUrl);
      }
    }
    this.s3UploadRecords.set([]);
    this.selectedS3ReviewUids.set(new Set());
  }

  private revokePreviewUrls(entries: ScannedUploadEntry[]): void {
    for (const entry of entries) {
      if (entry.previewUrl) {
        URL.revokeObjectURL(entry.previewUrl);
      }
    }
  }

  protected startS3Upload(cleanOnly: boolean): void {
    const allEntries = this.scannedUploads();
    const entries = cleanOnly
      ? allEntries.filter((x) => !x.hasWarnings)
      : allEntries.filter((x) => this.selectedUploadUids().has(x.uid));
    void this.executePerImageS3Upload(entries);
  }

  private async executePerImageS3Upload(entries: ScannedUploadEntry[]): Promise<void> {
    const p = this.project();
    if (!p || entries.length === 0) return;

    this.clearBanner();
    this.uploading.set(true);

    const initialRecords = entries.map((entry) => ({
      uid: entry.uid,
      fileName: entry.file.name,
      previewUrl: entry.previewUrl,
      entry,
      status: 'queued' as const,
    }));
    // Clear scannedUploads without revoking preview URLs because s3UploadRecords now owns them.
    this.scannedUploads.set([]);
    this.selectedFiles.set([]);
    this.selectedUploadUids.set(new Set());
    this.s3UploadRecords.set(initialRecords);
    this.selectedS3ReviewUids.set(new Set());

    await this.runS3TransferQueue(p.id, initialRecords.map((r) => r.uid));
  }

  protected retryFailedS3Uploads(): void {
    const p = this.project();
    if (!p || this.uploading()) return;
    const failedUids = this.s3UploadRecords()
      .filter((r) => r.status === 'failed')
      .map((r) => r.uid);
    if (failedUids.length === 0) return;

    const failedSet = new Set(failedUids);
    this.s3UploadRecords.update((list) =>
      list.map((r) => (failedSet.has(r.uid) ? { ...r, status: 'queued', error: undefined } : r)),
    );
    this.uploading.set(true);
    void this.runS3TransferQueue(p.id, failedUids);
  }

  private async runS3TransferQueue(projectId: string, uidsToUpload: string[]): Promise<void> {
    const queue = [...uidsToUpload];
    const workerCount = Math.min(3, queue.length);

    const runWorker = async () => {
      while (queue.length > 0) {
        const uid = queue.shift();
        if (!uid) break;
        const current = this.s3UploadRecords().find((r) => r.uid === uid);
        if (!current) continue;

        this.s3UploadRecords.update((list) =>
          list.map((r) => (r.uid === uid ? { ...r, status: 'uploading', error: undefined } : r)),
        );

        try {
          const created = await firstValueFrom(
            this.contributionsService.uploadData(
              projectId,
              [current.entry.file],
              [toClientUploadMeta(current.entry)],
              true,
            ),
          );
          const item = created[0];
          this.s3UploadRecords.update((list) =>
            list.map((r) => (r.uid === uid ? { ...r, status: 'uploaded', uploadedItem: item } : r)),
          );
          if (item) {
            this.dataItems.update((prev) => [item, ...prev.filter((x) => x.id !== item.id)]);
            this.selectedS3ReviewUids.update((prev) => {
              const next = new Set(prev);
              next.add(uid);
              return next;
            });
          }
        } catch (err: unknown) {
          const apiErr = err as { error?: { message?: string } };
          const message = apiErr?.error?.message || 'Upload failed';
          this.s3UploadRecords.update((list) =>
            list.map((r) => (r.uid === uid ? { ...r, status: 'failed', error: message } : r)),
          );
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    } finally {
      this.uploading.set(false);
    }

    const okCount = this.s3CompletedCount();
    const failCount = this.s3FailedCount();
    if (okCount > 0 && failCount === 0) {
      this.setBanner(`${okCount} image(s) uploaded to the project. Select them below to proceed to Data Review.`, 'success');
      this.toast.success(`${okCount} image(s) uploaded to project.`);
    } else if (failCount > 0) {
      this.setBanner(`${okCount} uploaded, ${failCount} failed. Retry failed items or proceed with uploaded ones.`, 'danger');
      this.toast.info(`${okCount} uploaded, ${failCount} failed.`);
    }
  }

  protected isS3ItemSelectedForReview(uid: string): boolean {
    return this.selectedS3ReviewUids().has(uid);
  }

  protected toggleS3ItemForReview(uid: string): void {
    this.selectedS3ReviewUids.update((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) {
        next.delete(uid);
      } else {
        next.add(uid);
      }
      return next;
    });
  }

  protected toggleSelectAllS3ForReview(): void {
    const ready = this.s3UploadRecords().filter((r) => r.status === 'uploaded');
    if (this.allS3ReadySelectedForReview()) {
      this.selectedS3ReviewUids.set(new Set());
    } else {
      this.selectedS3ReviewUids.set(new Set(ready.map((r) => r.uid)));
    }
  }

  protected submitS3ItemsForReview(): void {
    if (this.submittingReview()) return;
    const selected = this.selectedS3ReviewUids();
    const targets = this.s3UploadRecords().filter(
      (r) => r.status === 'uploaded' && r.uploadedItem && selected.has(r.uid),
    );
    const itemIds = targets.map((r) => r.uploadedItem!.id);
    if (itemIds.length === 0) return;

    this.confirmDialog.confirm(
      {
        title: 'Submit to Data Review?',
        message: `Are you sure you want to submit ${itemIds.length} selected image(s) to Admin Data Review?`,
        confirmLabel: `Submit ${itemIds.length} image(s)`,
        cancelLabel: 'Cancel',
        tone: 'primary',
      },
      () => {
        this.submittingReview.set(true);
        this.contributionsService.submitForDataReview(itemIds).subscribe({
          next: (res) => {
            const updatedById = new Map(res.items.map((it) => [it.id, it]));
            const targetUidSet = new Set(targets.map((t) => t.uid));
            this.s3UploadRecords.update((list) =>
              list.map((r) =>
                targetUidSet.has(r.uid)
                  ? {
                      ...r,
                      status: 'submitted',
                      uploadedItem: updatedById.get(r.uploadedItem?.id || '') ?? r.uploadedItem,
                    }
                  : r,
              ),
            );
            this.selectedS3ReviewUids.update((prev) => {
              const next = new Set(prev);
              for (const u of targetUidSet) next.delete(u);
              return next;
            });
            this.dataItems.update((prev) =>
              prev.map((item) => updatedById.get(item.id) ?? item),
            );
            this.submittingReview.set(false);
            this.setBanner(`${res.processed_count} image(s) submitted to Data Review.`, 'success');
            this.toast.success(`${res.processed_count} image(s) moved to Data Review.`);
          },
          error: (err) => {
            this.submittingReview.set(false);
            const message = err?.error?.message || 'Could not submit images for Data Review.';
            this.setBanner(message, 'danger');
            this.toast.error('Submit for review failed.');
          },
        });
      },
    );
  }

  protected submitSingleItemForReview(item: DataItem): void {
    if (this.submittingReview()) return;
    this.confirmDialog.confirm(
      {
        title: 'Submit image to Data Review?',
        message: `Are you sure you want to submit "${item.file_name}" to Admin Data Review?`,
        confirmLabel: 'Submit to Data Review',
        cancelLabel: 'Cancel',
        tone: 'primary',
      },
      () => {
        this.submittingReview.set(true);
        this.contributionsService.submitForDataReview([item.id]).subscribe({
          next: (res) => {
            const updated = res.items[0];
            if (updated) {
              this.dataItems.update((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
            }
            this.submittingReview.set(false);
            this.toast.success(`"${item.file_name}" sent to Data Review.`);
          },
          error: (err) => {
            this.submittingReview.set(false);
            this.toast.error(err?.error?.message || 'Could not submit item for review.');
          },
        });
      },
    );
  }

  protected canAnnotate(item: DataItem): boolean {
    if (this.isProjectAdmin()) {
      return item.status !== 'uploaded' && item.status !== 'pending_data_review' && item.status !== 'rejected';
    }
    return item.status === 'unannotated' || item.status === 'in_annotation' || item.status === 'changes_requested';
  }

  protected onTimelineItemUpdated(updated: DataItem): void {
    this.dataItems.update((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
  }

  protected onTimelineItemDeleted(itemId: string): void {
    this.dataItems.update((prev) => prev.filter((x) => x.id !== itemId));
  }

  protected clearBanner(): void {
    this.bannerMessage.set('');
  }

  private isValidSection(value: string): value is ProjectSection {
    return ['overview', 'taxonomy', 'upload', 'assignments', 'access', 'data'].includes(value);
  }

  private setBanner(message: string, tone: BannerTone): void {
    this.bannerMessage.set(message);
    this.bannerTone.set(tone);
  }

  protected formatMode(mode: string): string {
    return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected formatStatus(status: string): string {
    return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected compactItemStatus(status: string): string {
    switch (status) {
      case 'uploaded':
        return 'Uploaded';
      case 'pending_data_review':
        return 'Data QA';
      case 'pending_annotation_review':
        return 'Label QA';
      case 'approved_for_dataset':
        return 'Approved';
      case 'changes_requested':
        return 'Changes';
      case 'in_annotation':
        return 'Draft';
      case 'unannotated':
        return 'Ready';
      default:
        return status.replace(/_/g, ' ');
    }
  }

  protected accessLabel(status: Project['my_access_status']): string {
    switch (status) {
      case 'approved':
        return 'Access approved';
      case 'pending':
        return 'Access pending';
      case 'rejected':
        return 'Access declined';
      default:
        return 'Access required';
    }
  }

  protected accessTone(status: Project['my_access_status']): StatusTone {
    switch (status) {
      case 'approved':
        return 'success';
      case 'pending':
        return 'warning';
      case 'rejected':
        return 'danger';
      default:
        return 'neutral';
    }
  }

  protected memberStatusLabel(status: string): string {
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

  protected ringDashOffset(score: number): number {
    const clamped = Math.max(0, Math.min(100, score));
    return this.ringCircumference * (1 - clamped / 100);
  }

  protected healthRingColor(health?: ProjectHealth): string {
    switch (health?.health_status) {
      case 'dataset_ready':
        return '#10b981';
      case 'needs_attention':
        return '#f59e0b';
      case 'in_progress':
        return '#6366f1';
      default:
        return '#94a3b8';
    }
  }

  protected healthLabel(health?: ProjectHealth): string {
    switch (health?.health_status) {
      case 'dataset_ready':
        return 'Dataset ready';
      case 'needs_attention':
        return 'Needs attention';
      case 'in_progress':
        return 'Active pipeline';
      default:
        return 'Not started';
    }
  }

  protected exampleTypeLabel(kind: string): string {
    switch (kind) {
      case 'good':
        return 'Do · Good Example';
      case 'avoid':
        return 'Avoid · Bad Example';
      default:
        return 'Reference';
    }
  }

  protected exampleTypeShort(kind: string): string {
    switch (kind) {
      case 'good':
        return 'Do';
      case 'avoid':
        return 'Avoid';
      default:
        return 'Ref';
    }
  }

  protected exampleTypeBadgeClass(kind: string): string {
    switch (kind) {
      case 'good':
        return 'bg-emerald-500/85 text-white';
      case 'avoid':
        return 'bg-rose-500/90 text-white';
      default:
        return 'bg-slate-900/80 text-slate-100';
    }
  }

  protected radarAxisPoint(index: number, total: number, scale: number): { x: number; y: number } {
    const angle = (Math.PI * 2 * index) / total - Math.PI / 2;
    const radius = 92 * scale;
    return {
      x: Number((140 + Math.cos(angle) * radius).toFixed(2)),
      y: Number((140 + Math.sin(angle) * radius).toFixed(2)),
    };
  }

  protected radarRingPoints(total: number, scale: number): string {
    return Array.from({ length: total }, (_, idx) => {
      const pt = this.radarAxisPoint(idx, total, scale);
      return `${pt.x},${pt.y}`;
    }).join(' ');
  }

  protected radarSharePolygon(classes: ClassRadar['classes']): string {
    const total = classes.length;
    if (total < 3) return '';
    const maxShare = Math.max(...classes.map((c) => c.share_percent), 1);
    return classes
      .map((c, idx) => {
        const norm = Math.max(0.08, c.share_percent / maxShare);
        const pt = this.radarAxisPoint(idx, total, norm);
        return `${pt.x},${pt.y}`;
      })
      .join(' ');
  }

  protected radarStabilityPolygon(classes: ClassRadar['classes']): string {
    const total = classes.length;
    if (total < 3) return '';
    return classes
      .map((c, idx) => {
        const norm = Math.max(0.1, c.stability_score / 100);
        const pt = this.radarAxisPoint(idx, total, norm);
        return `${pt.x},${pt.y}`;
      })
      .join(' ');
  }

  protected imbalanceLabel(status: string): string {
    switch (status) {
      case 'empty':
        return 'No samples';
      case 'underrepresented':
        return 'Underrepresented';
      case 'dominant':
        return 'Dominant';
      default:
        return 'Balanced';
    }
  }

  protected imbalanceBadgeClass(status: string): string {
    switch (status) {
      case 'empty':
        return 'bg-slate-500/15 text-slate-600 dark:text-slate-300';
      case 'underrepresented':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
      case 'dominant':
        return 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300';
      default:
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    }
  }

  protected confusionSeverityClass(severity: string): string {
    switch (severity) {
      case 'high':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
      case 'medium':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
      default:
        return 'bg-slate-500/15 text-slate-600 dark:text-slate-300';
    }
  }

  protected loadProjectAssignments(projectId: string): void {
    this.contributionsService.getProjectAssignments(projectId).subscribe({
      next: (overview) => {
        this.assignmentOverview.set(overview);
        if (overview.unassigned_ready_count > 0 && (this.batchAssignCount < 1 || this.batchAssignCount > overview.unassigned_ready_count)) {
          this.batchAssignCount = overview.unassigned_ready_count;
        }
        if (!this.batchAssigneeId && overview.collaborators.length > 0) {
          this.batchAssigneeId = overview.collaborators[0].user_id;
        }
      },
      error: () => undefined,
    });
  }

  protected submitProjectBatch(): void {
    const p = this.project();
    if (!p || !this.batchAssigneeId || this.batchAssignCount < 1) return;
    this.assigningBatch.set(true);
    this.clearBanner();
    this.contributionsService
      .assignBatch(p.id, {
        assignee_id: this.batchAssigneeId,
        count: Number(this.batchAssignCount),
        notes: this.batchAssignNotes.trim(),
      })
      .subscribe({
        next: (batch) => {
          this.assigningBatch.set(false);
          this.batchAssignNotes = '';
          this.setBanner(`${batch.title} (${batch.item_count} image(s)) assigned to ${batch.assignee_name}.`, 'success');
          this.toast.success(`${batch.title} assigned to ${batch.assignee_name}.`);
          this.loadProjectAssignments(p.id);
          this.loadProjectData(p.id);
        },
        error: (err) => {
          this.assigningBatch.set(false);
          const msg = err?.error?.message || 'Failed to assign annotation batch.';
          this.setBanner(msg, 'danger');
          this.toast.error(msg);
        },
      });
  }

  protected recallProjectBatch(batch: AnnotationBatch): void {
    const p = this.project();
    if (!p || this.recallingBatchId()) return;
    this.confirmDialog.confirm(
      {
        title: `Recall ${batch.title}?`,
        message: `Return all ${batch.item_count} images assigned to ${batch.assignee_name} back to the unassigned pool?`,
        confirmLabel: 'Recall batch',
      },
      () => {
        this.recallingBatchId.set(batch.id);
        this.contributionsService.recallBatch(p.id, batch.id).subscribe({
          next: () => {
            this.recallingBatchId.set(null);
            this.toast.success(`${batch.title} recalled to unassigned pool.`);
            this.loadProjectAssignments(p.id);
            this.loadProjectData(p.id);
          },
          error: (err) => {
            this.recallingBatchId.set(null);
            this.toast.error(err?.error?.message || 'Could not recall batch.');
          },
        });
      },
    );
  }

  protected annotateUnassignedMyself(overview: ProjectAssignmentOverview): void {
    if (overview.first_unassigned_id) {
      void this.router.navigate(['/annotations', overview.first_unassigned_id]);
      return;
    }
    void this.router.navigate(['/annotations'], { queryParams: { projectId: overview.project_id } });
  }

  protected halfReady(n: number): number {
    return Math.max(1, Math.floor(n / 2));
  }

  protected batchStatusLabel(status: string): string {
    switch (status) {
      case 'pending_acceptance':
        return 'Awaiting Acceptance';
      case 'accepted':
        return 'Accepted';
      case 'in_progress':
        return 'In Progress';
      case 'completed':
        return 'Completed';
      default:
        return status;
    }
  }

  protected batchStatusTone(status: string): StatusTone {
    switch (status) {
      case 'pending_acceptance':
        return 'warning';
      case 'accepted':
        return 'info';
      case 'in_progress':
        return 'info';
      case 'completed':
        return 'success';
      default:
        return 'neutral';
    }
  }

  protected updateProjectAnnotationMode(mode: AnnotationMode): void {
    const p = this.project();
    if (!p || !this.isProjectAdmin() || mode === p.annotation_type || this.updatingMode()) return;
    this.updatingMode.set(true);
    this.projectsService.updateAnnotationType(p.id, mode).subscribe({
      next: (updated) => {
        this.updatingMode.set(false);
        this.project.set(updated);
        this.setBanner(`Project annotation mode updated to ${this.formatMode(updated.annotation_type)}.`, 'success');
        this.toast.success(`Annotation mode set to ${this.formatMode(updated.annotation_type)}.`);
      },
      error: (err) => {
        this.updatingMode.set(false);
        this.toast.error(err?.error?.message || 'Could not update project annotation mode.');
      },
    });
  }
}

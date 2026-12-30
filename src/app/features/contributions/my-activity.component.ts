import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ApiClientService } from '../../core/services/api-client.service';
import { ProjectAccessService } from '../../core/services/project-access.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ItemTimelineModalComponent } from '../../shared/components/item-timeline-modal/item-timeline-modal.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { StatusTone } from '../../shared/models/dashboard.model';
import { DataItem, MyActivity, MyActivityEvent, Project } from '../../shared/models/platform.model';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { ProjectsService } from '../projects/projects.service';
import { ContributionsService } from './contributions.service';

@Component({
  selector: 'dn-my-activity',
  standalone: true,
  imports: [
    DatePipe,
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
        eyebrow="Collaborator Workspace"
        title="My Activity & Submission Timeline"
        subtitle="Track your project access, uploaded images, annotation progress, admin QA outcomes, and full chronological history."
      >
        <a routerLink="/projects" class="dn-btn dn-btn-secondary">
          <mat-icon class="!text-[16px] !h-4 !w-4">workspaces</mat-icon>
          Projects
        </a>
        <a routerLink="/annotations" class="dn-btn dn-btn-primary">
          <mat-icon class="!text-[16px] !h-4 !w-4">draw</mat-icon>
          Annotation Studio
        </a>
      </dn-page-header>

      @if (loading()) {
        <dn-loading-skeleton [count]="4" gridClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />
      } @else if (error()) {
        <dn-empty-state
          icon="error_outline"
          title="Could not load activity"
          [description]="error()"
          actionLabel="Retry"
          (actionClick)="load()"
        />
      } @else if (activity(); as act) {
        <!-- Summary Strip -->
        <section class="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 mb-5">
          <div class="dn-card p-3.5 sm:p-4">
            <p class="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[var(--dn-text-subtle)]">Uploaded Images</p>
            <div class="mt-1.5 sm:mt-2 flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
              <p class="dn-data-value text-xl sm:text-2xl font-bold">{{ act.stats.total_uploaded }}</p>
              <span class="text-[11px] sm:text-xs text-amber-600 dark:text-amber-400">{{ act.stats.pending_data_review }} pending QA</span>
            </div>
          </div>
          <div class="dn-card p-3.5 sm:p-4">
            <p class="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[var(--dn-text-subtle)]">Ready to Annotate</p>
            <div class="mt-1.5 sm:mt-2 flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
              <p class="dn-data-value text-xl sm:text-2xl font-bold text-indigo-600 dark:text-indigo-400">{{ act.stats.ready_to_annotate }}</p>
              <span class="text-[11px] sm:text-xs text-[var(--dn-text-muted)]">{{ act.stats.approved_for_annotate }} data approved</span>
            </div>
          </div>
          <div class="dn-card p-3.5 sm:p-4">
            <p class="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[var(--dn-text-subtle)]">Annotated by Me</p>
            <div class="mt-1.5 sm:mt-2 flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
              <p class="dn-data-value text-xl sm:text-2xl font-bold">{{ act.stats.annotated_by_me }}</p>
              <span class="text-[11px] sm:text-xs text-amber-600 dark:text-amber-400">{{ act.stats.pending_label_qa }} in Label QA</span>
            </div>
          </div>
          <div class="dn-card p-3.5 sm:p-4">
            <p class="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[var(--dn-text-subtle)]">Dataset &amp; Feedback</p>
            <div class="mt-1.5 sm:mt-2 flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
              <p class="dn-data-value text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">{{ act.stats.approved_for_dataset }}</p>
              <span class="text-[11px] sm:text-xs text-rose-600 dark:text-rose-400">
                {{ act.stats.changes_requested + act.stats.rejected_uploads }} need action
              </span>
            </div>
          </div>
        </section>

        <!-- Section Navigation Tabs -->
        <nav
          class="mb-5 flex gap-1.5 overflow-x-auto rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface)] p-1.5 shadow-[var(--dn-shadow-xs)]"
          aria-label="My activity sections"
        >
          <button
            type="button"
            (click)="activeTab.set('timeline')"
            class="dn-btn shrink-0"
            [class.dn-btn-primary]="activeTab() === 'timeline'"
            [class.dn-btn-ghost]="activeTab() !== 'timeline'"
          >
            <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">timeline</mat-icon>
            <span>Activity Timeline</span>
            <span class="dn-code !border-transparent !bg-black/10 !text-current dark:!bg-white/10">
              {{ act.events.length }}
            </span>
          </button>

          <button
            type="button"
            (click)="activeTab.set('submissions')"
            class="dn-btn shrink-0"
            [class.dn-btn-primary]="activeTab() === 'submissions'"
            [class.dn-btn-ghost]="activeTab() !== 'submissions'"
          >
            <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">perm_media</mat-icon>
            <span>My Uploads &amp; Labels</span>
            <span class="dn-code !border-transparent !bg-black/10 !text-current dark:!bg-white/10">
              {{ act.items.length }}
            </span>
          </button>

          <button
            type="button"
            (click)="activeTab.set('access')"
            class="dn-btn shrink-0"
            [class.dn-btn-primary]="activeTab() === 'access'"
            [class.dn-btn-ghost]="activeTab() !== 'access'"
          >
            <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">vpn_key</mat-icon>
            <span>Project Access</span>
            <span class="dn-code !border-transparent !bg-black/10 !text-current dark:!bg-white/10">
              {{ projects().length }}
            </span>
          </button>
        </nav>

        @switch (activeTab()) {
          @case ('timeline') {
            <section class="dn-card dn-fade-in">
              <div class="dn-card-header flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 class="dn-card-title">Chronological Activity Timeline</h2>
                  <p class="dn-card-subtitle">Every action you performed along with admin QA reviews and feedback on your submissions.</p>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  @for (f of eventFilters; track f.key) {
                    <button
                      type="button"
                      (click)="eventFilter.set(f.key)"
                      class="dn-btn !px-3 !py-1.5 !text-xs"
                      [class.dn-btn-primary]="eventFilter() === f.key"
                      [class.dn-btn-secondary]="eventFilter() !== f.key"
                    >
                      {{ f.label }}
                    </button>
                  }
                </div>
              </div>
              <div class="dn-card-body">
                @if (filteredEvents().length === 0) {
                  <dn-empty-state
                    icon="timeline"
                    title="No activity recorded yet"
                    description="Upload images to a project or annotate approved data to see your full activity timeline here."
                  />
                } @else {
                  <ol class="relative border-l border-[var(--dn-border)] ml-2 sm:ml-3 space-y-4 pl-4 sm:pl-6">
                    @for (ev of filteredEvents(); track ev.id) {
                      <li class="relative">
                        <span
                          class="absolute -left-[23px] sm:-left-[31px] top-2 flex h-3.5 w-3.5 rounded-full ring-4 ring-[var(--dn-surface)]"
                          [class]="dotColor(ev.event_type)"
                        ></span>
                        <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3 sm:p-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <div class="min-w-0 space-y-1.5">
                            <div class="flex flex-wrap items-center gap-2">
                              <span class="text-sm font-semibold">{{ ev.summary }}</span>
                              <span class="dn-chip !px-2 !py-0 !text-[10px]">
                                {{ ev.is_own_action ? 'You' : ev.actor_name }} ({{ ev.actor_role }})
                              </span>
                              @if (ev.batch_title) {
                                <span class="dn-code !text-[10px]">{{ ev.batch_title }}</span>
                              }
                              @if (ev.item_count > 1) {
                                <span class="dn-chip !px-2 !py-0 !text-[10px] !bg-indigo-500/10 !text-indigo-700 dark:!text-indigo-300 !border-indigo-500/20">
                                  {{ ev.item_count }} images
                                </span>
                              }
                            </div>
                            <div class="flex flex-wrap items-center gap-2 text-xs text-[var(--dn-text-muted)]">
                              @if (ev.item_file_name) {
                                <span class="font-mono text-indigo-600 dark:text-indigo-300">{{ ev.item_file_name }}</span>
                                <span>·</span>
                              }
                              @if (ev.project_name) {
                                <span>{{ ev.project_name }}</span>
                                <span>·</span>
                              }
                              <span class="font-mono text-[11px]">
                                {{ ev.from_status ? formatStatus(ev.from_status) + ' → ' : '' }}{{ formatStatus(ev.to_status || ev.item_status) }}
                              </span>
                            </div>
                            @if (ev.details) {
                              <p class="text-xs text-[var(--dn-text-muted)] break-words">{{ ev.details }}</p>
                            }
                          </div>

                          <div class="flex shrink-0 items-center gap-3">
                            <span class="text-xs text-[var(--dn-text-muted)]" [title]="ev.created_at | date: 'medium'">
                              {{ ev.created_at | relativeTime }}
                            </span>
                            <button
                              type="button"
                              (click)="openEventTimeline(ev)"
                              class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                            >
                              <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
                              Timeline
                            </button>
                          </div>
                        </div>
                      </li>
                    }
                  </ol>
                }
              </div>
            </section>
          }

          @case ('submissions') {
            <section class="dn-card dn-fade-in">
              <div class="dn-card-header flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 class="dn-card-title">My Uploads &amp; Labels</h2>
                  <p class="dn-card-subtitle">Live status of every image you uploaded or annotated.</p>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  @for (tab of itemTabs; track tab.key) {
                    <button
                      type="button"
                      (click)="itemFilter.set(tab.key)"
                      class="dn-btn !px-3 !py-1.5 !text-xs"
                      [class.dn-btn-primary]="itemFilter() === tab.key"
                      [class.dn-btn-secondary]="itemFilter() !== tab.key"
                    >
                      {{ tab.label }}
                    </button>
                  }
                </div>
              </div>
              <div class="dn-card-body">
                @if (filteredItems().length === 0) {
                  <dn-empty-state
                    icon="perm_media"
                    title="No items in this view"
                    description="Upload images to a project or annotate approved data to track status updates here."
                  />
                } @else {
                  <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
                    @for (item of filteredItems(); track item.id) {
                      <article class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-3 sm:p-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div class="flex items-start sm:items-center gap-3 min-w-0">
                          <div class="relative h-14 w-20 sm:h-16 sm:w-24 shrink-0 overflow-hidden rounded-lg border border-[var(--dn-border)] bg-slate-950">
                            <img
                              [src]="api.resolveAssetUrl(item.file_url)"
                              [alt]="item.file_name"
                              class="h-full w-full object-cover"
                              loading="lazy"
                            />
                            <button
                              type="button"
                              (click)="openItemTimeline(item.id, item.project_id, item.project_name)"
                              class="absolute left-1 top-1 inline-flex items-center gap-0.5 rounded bg-slate-900/85 hover:bg-indigo-600 px-1.5 py-0.5 text-[10px] font-medium text-white"
                              title="View timeline up to current stage"
                            >
                              <mat-icon class="!text-[11px] !h-3 !w-3">history</mat-icon>
                            </button>
                          </div>
                          <div class="min-w-0 space-y-1">
                            <p class="truncate text-sm font-semibold" [title]="item.file_name">{{ item.file_name }}</p>
                            <p class="dn-caption truncate">{{ item.project_name }} · {{ item.updated_at | relativeTime }}</p>
                            <div class="flex flex-wrap items-center gap-1.5">
                              <dn-status-badge [label]="formatStatus(item.status)" [tone]="statusTone(item.status)" />
                              @if (item.data_review_note) {
                                <span class="text-[11px] text-amber-600 dark:text-amber-300 truncate max-w-[200px]" [title]="item.data_review_note">
                                  Data QA: {{ item.data_review_note }}
                                </span>
                              }
                              @if (item.annotation_review_note) {
                                <span class="text-[11px] text-rose-600 dark:text-rose-300 truncate max-w-[200px]" [title]="item.annotation_review_note">
                                  Label QA: {{ item.annotation_review_note }}
                                </span>
                              }
                            </div>
                          </div>
                        </div>

                        <div class="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            (click)="openItemTimeline(item.id, item.project_id, item.project_name)"
                            class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                          >
                            <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
                            Timeline
                          </button>
                          @if (canAnnotate(item)) {
                            <button type="button" (click)="openAnnotate(item)" class="dn-btn dn-btn-primary !px-2.5 !py-1.5 !text-xs">
                              @if (!projectAccess.isUnlocked(item.project_id)) {
                                <mat-icon class="!text-[14px] !h-3.5 !w-3.5">lock</mat-icon>
                              }
                              Annotate
                            </button>
                          }
                        </div>
                      </article>
                    }
                  </div>
                }
              </div>
            </section>
          }

          @case ('access') {
            <section class="dn-card dn-fade-in">
              <div class="dn-card-header">
                <div>
                  <h2 class="dn-card-title">Project Access Status</h2>
                  <p class="dn-card-subtitle">Request access to projects or jump straight into approved workspaces to upload and annotate.</p>
                </div>
                <span class="dn-chip">{{ projects().length }} project(s)</span>
              </div>
              <div class="dn-card-body !p-0">
                @if (projects().length === 0) {
                  <div class="p-4 sm:p-5">
                    <dn-empty-state
                      icon="workspaces"
                      title="No projects available yet"
                      description="Ask an administrator to create a project so you can request access and begin contributing."
                    />
                  </div>
                } @else {
                  <div class="dn-table-wrap !border-0 !rounded-none">
                    <table class="dn-table min-w-[600px]">
                      <thead>
                        <tr>
                          <th class="dn-th">Project</th>
                          <th class="dn-th">Mode &amp; Classes</th>
                          <th class="dn-th">Access Status</th>
                          <th class="dn-th text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (p of projects(); track p.id) {
                          <tr class="dn-tr">
                            <td class="dn-td">
                              <span class="text-sm font-semibold">{{ p.name }}</span>
                            </td>
                            <td class="dn-td text-xs text-[var(--dn-text-muted)]">
                              {{ formatStatus(p.annotation_type) }} · {{ p.classes.length }} classes
                            </td>
                            <td class="dn-td">
                              <dn-status-badge [label]="accessLabel(p.my_access_status)" [tone]="accessTone(p.my_access_status)" />
                            </td>
                            <td class="dn-td text-right">
                              <div class="inline-flex flex-wrap items-center justify-end gap-2">
                                @if (p.my_access_status === 'approved') {
                                  @if (p.my_can_upload !== false) {
                                    <button type="button" (click)="openProject(p, 'upload')" class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs">
                                      @if (projectAccess.needsCodeUnlock(p)) {
                                        <mat-icon class="!text-[14px] !h-3.5 !w-3.5">lock</mat-icon>
                                      }
                                      Add Data
                                    </button>
                                  } @else {
                                    <span
                                      class="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300"
                                      title="Data upload has been blocked for your account on this project by an administrator"
                                    >
                                      <mat-icon class="!text-[14px] !h-3.5 !w-3.5">block</mat-icon>
                                      Upload blocked
                                    </span>
                                  }
                                  <button type="button" (click)="openProject(p)" class="dn-btn dn-btn-primary !px-2.5 !py-1.5 !text-xs">
                                    @if (projectAccess.needsCodeUnlock(p)) {
                                      <mat-icon class="!text-[14px] !h-3.5 !w-3.5">lock</mat-icon>
                                    }
                                    Open project
                                  </button>
                                } @else if (p.my_access_status === 'pending') {
                                  <span class="text-xs text-amber-600 dark:text-amber-300 font-medium inline-flex items-center gap-1">
                                    <mat-icon class="!text-[14px] !h-3.5 !w-3.5">hourglass_top</mat-icon>
                                    Waiting for admin approval
                                  </span>
                                } @else {
                                  <button
                                    type="button"
                                    (click)="requestAccess(p.id)"
                                    [disabled]="requestingProjectId() === p.id"
                                    class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                                  >
                                    <mat-icon class="!text-[14px] !h-3.5 !w-3.5">lock_open</mat-icon>
                                    {{ requestingProjectId() === p.id ? 'Requesting...' : 'Request access' }}
                                  </button>
                                }
                              </div>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
              </div>
            </section>
          }
        }
      }

      <!-- Detailed Batch / Bulk Activity Modal -->
      <dn-modal
        [open]="selectedGroupEvent() !== null"
        size="xl"
        [title]="selectedGroupEvent()?.summary || 'Batch Activity Timeline'"
        [subtitle]="
          selectedGroupEvent()
            ? (selectedGroupEvent()!.project_name || 'Project') +
              ' · ' +
              (selectedGroupEvent()!.is_own_action ? 'You' : selectedGroupEvent()!.actor_name) +
              ' (' +
              selectedGroupEvent()!.actor_role +
              ') · ' +
              (selectedGroupEvent()!.created_at | date: 'MMM d, y · h:mm a')
            : ''
        "
        (closed)="selectedGroupEvent.set(null)"
      >
        @if (selectedGroupEvent(); as gev) {
          <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] px-4 py-3 text-xs">
              <div class="flex flex-wrap items-center gap-2">
                @if (gev.batch_title) {
                  <span class="dn-code !font-bold !text-indigo-600 dark:!text-indigo-300">{{ gev.batch_title }}</span>
                }
                <span class="font-semibold text-[var(--dn-text)]">
                  {{ gev.batch_items?.length ?? gev.item_count }} images in this activity
                </span>
              </div>
              <span class="font-mono text-[11px] text-[var(--dn-text-muted)]">
                {{ gev.from_status ? formatStatus(gev.from_status) + ' → ' : '' }}{{ formatStatus(gev.to_status || gev.item_status) }}
              </span>
            </div>

            <div class="dn-card overflow-hidden">
              <div class="dn-table-wrap !border-0 !rounded-none max-h-[58vh] overflow-y-auto">
                <table class="dn-table min-w-[600px]">
                  <thead>
                    <tr>
                      <th class="dn-th">Image</th>
                      <th class="dn-th">Stage</th>
                      <th class="dn-th">Details</th>
                      <th class="dn-th text-right">Item Timeline</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (bi of gev.batch_items ?? []; track bi.data_item_id) {
                      <tr class="dn-tr">
                        <td class="dn-td max-w-[260px]">
                          <div class="flex items-center gap-2.5 min-w-0">
                            @if (bi.file_url) {
                              <img
                                [src]="api.resolveAssetUrl(bi.file_url)"
                                [alt]="bi.file_name"
                                class="h-10 w-14 shrink-0 rounded-lg border border-[var(--dn-border)] object-cover bg-slate-950"
                                loading="lazy"
                              />
                            }
                            <div class="min-w-0">
                              <p class="truncate text-xs font-semibold text-[var(--dn-text)]" [title]="bi.file_name">
                                {{ bi.file_name }}
                              </p>
                              <p class="text-[11px] text-[var(--dn-text-muted)]">
                                {{ bi.created_at | date: 'h:mm:ss a' }}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td class="dn-td">
                          <dn-status-badge [label]="formatStatus(bi.item_status)" [tone]="statusTone(bi.item_status)" />
                        </td>
                        <td class="dn-td text-xs text-[var(--dn-text-muted)] max-w-[220px]">
                          <span class="block truncate" [title]="bi.details || ''">
                            {{ bi.details || (bi.from_status ? formatStatus(bi.from_status) + ' → ' + formatStatus(bi.to_status || bi.item_status) : '—') }}
                          </span>
                        </td>
                        <td class="dn-td text-right">
                          <button
                            type="button"
                            (click)="openSingleItemTimeline(bi.data_item_id)"
                            class="dn-btn dn-btn-secondary !px-2.5 !py-1 !text-xs"
                          >
                            <mat-icon class="!text-[14px] !h-3.5 !w-3.5">history</mat-icon>
                            Timeline
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        }
      </dn-modal>

      <dn-item-timeline-modal
        [itemId]="timelineItemId()"
        (closed)="timelineItemId.set(null)"
        (itemUpdated)="load()"
        (itemDeleted)="load()"
      />
    </div>
  `,
})
export class MyActivityComponent implements OnInit {
  private readonly contributionsService = inject(ContributionsService);
  private readonly projectsService = inject(ProjectsService);
  private readonly router = inject(Router);
  protected readonly projectAccess = inject(ProjectAccessService);
  protected readonly auth = inject(AuthService);
  protected readonly api = inject(ApiClientService);
  private readonly toast = inject(ToastService);

  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly activity = signal<MyActivity | null>(null);
  protected readonly projects = signal<Project[]>([]);
  protected readonly timelineItemId = signal<string | null>(null);
  protected readonly selectedGroupEvent = signal<MyActivityEvent | null>(null);
  protected readonly requestingProjectId = signal<string | null>(null);
  protected readonly activeTab = signal<'timeline' | 'submissions' | 'access'>('timeline');
  protected readonly eventFilter = signal<'all' | 'mine' | 'qa'>('all');
  protected readonly itemFilter = signal<'all' | 'pending' | 'editable' | 'approved' | 'rejected'>('all');

  protected readonly eventFilters = [
    { key: 'all' as const, label: 'All' },
    { key: 'mine' as const, label: 'My Actions' },
    { key: 'qa' as const, label: 'QA Updates' },
  ];

  protected readonly itemTabs = [
    { key: 'all' as const, label: 'All' },
    { key: 'pending' as const, label: 'In Review' },
    { key: 'editable' as const, label: 'Annotatable' },
    { key: 'approved' as const, label: 'Approved' },
    { key: 'rejected' as const, label: 'Rejected' },
  ];

  protected readonly filteredEvents = computed(() => {
    const events = this.activity()?.events ?? [];
    switch (this.eventFilter()) {
      case 'mine':
        return events.filter((e) => e.is_own_action);
      case 'qa':
        return events.filter((e) => !e.is_own_action);
      default:
        return events;
    }
  });

  protected readonly filteredItems = computed(() => {
    const items = this.activity()?.items ?? [];
    switch (this.itemFilter()) {
      case 'pending':
        return items.filter((i) => i.status === 'pending_data_review' || i.status === 'pending_annotation_review');
      case 'editable':
        return items.filter((i) => i.status === 'unannotated' || i.status === 'in_annotation' || i.status === 'changes_requested');
      case 'approved':
        return items.filter((i) => i.status === 'approved_for_dataset');
      case 'rejected':
        return items.filter((i) => i.status === 'rejected');
      default:
        return items;
    }
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      activity: this.contributionsService.getMyActivity(),
      projects: this.projectsService.listProjects(),
    }).subscribe({
      next: ({ activity, projects }) => {
        this.activity.set(activity);
        this.projects.set(projects);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Unable to load your activity timeline.');
        this.loading.set(false);
      },
    });
  }

  protected openEventTimeline(ev: MyActivityEvent): void {
    if ((ev.batch_items?.length ?? 0) > 1) {
      this.selectedGroupEvent.set(ev);
      return;
    }
    this.openItemTimeline(ev.data_item_id, ev.project_id, ev.project_name);
  }

  protected openSingleItemTimeline(itemId: string): void {
    const gev = this.selectedGroupEvent();
    this.selectedGroupEvent.set(null);
    this.openItemTimeline(itemId, gev?.project_id, gev?.project_name);
  }

  protected openItemTimeline(itemId: string, projectId?: string, projectName?: string): void {
    if (!this.auth.isAdmin() && projectId && !this.projectAccess.isUnlocked(projectId)) {
      this.projectAccess.requestUnlock(projectId, projectName || 'Project', () => {
        this.timelineItemId.set(itemId);
      });
      return;
    }
    this.timelineItemId.set(itemId);
  }

  protected openProject(project: Project, section?: string): void {
    this.projectAccess.openWithCodeCheck(project, () => {
      void this.router.navigate(['/projects', project.id], section ? { queryParams: { section } } : undefined);
    });
  }

  protected openAnnotate(item: DataItem): void {
    if (this.auth.isAdmin()) {
      void this.router.navigate(['/annotations', item.id]);
      return;
    }
    this.projectAccess.requestUnlock(item.project_id, item.project_name || 'Project', () => {
      void this.router.navigate(['/annotations', item.id]);
    });
  }

  protected requestAccess(projectId: string): void {
    if (this.requestingProjectId()) return;
    this.requestingProjectId.set(projectId);
    this.projectsService.requestAccess(projectId).subscribe({
      next: () => {
        this.requestingProjectId.set(null);
        this.toast.success('Project access request submitted for admin approval.');
        this.load();
      },
      error: (err) => {
        this.requestingProjectId.set(null);
        this.toast.error(err?.error?.message || 'Failed to submit access request.');
      },
    });
  }

  protected canAnnotate(item: DataItem): boolean {
    return item.status === 'unannotated' || item.status === 'in_annotation' || item.status === 'changes_requested';
  }

  protected accessLabel(status: string): string {
    switch (status) {
      case 'approved':
        return 'Approved';
      case 'pending':
        return 'Pending';
      case 'rejected':
        return 'Declined';
      default:
        return 'No access';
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
        return 'neutral';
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

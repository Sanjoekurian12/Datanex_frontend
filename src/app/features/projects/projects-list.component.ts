import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';
import { ProjectAccessService } from '../../core/services/project-access.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { AnnotationMode, Project, ProjectHealth } from '../../shared/models/platform.model';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { ProjectsService } from './projects.service';

interface DraftClassRow {
  name: string;
  color: string;
}

@Component({
  selector: 'dn-projects-list',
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
    RelativeTimePipe,
  ],
  template: `
    <div class="dn-page">
      <dn-page-header
        eyebrow="Workspace directory"
        title="Projects"
        subtitle="Create annotation workspaces, define label taxonomies, and manage collaborator access from one place."
      >
        @if (auth.isAdmin()) {
          <button type="button" (click)="openCreateModal()" class="dn-btn dn-btn-primary">
            <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">add</mat-icon>
            New project
          </button>
        }
      </dn-page-header>

      <section class="dn-card dn-card-body mb-6">
        <div class="flex flex-wrap items-end gap-3">
          <div class="w-full min-w-0 sm:min-w-[240px] sm:flex-1 max-w-md">
            <label class="dn-label" for="project-search">Search projects</label>
            <div class="relative">
              <mat-icon class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 !text-[18px] !h-[18px] !w-[18px] text-slate-400">
                search
              </mat-icon>
              <input
                id="project-search"
                type="search"
                [ngModel]="searchTerm()"
                (ngModelChange)="searchTerm.set($event)"
                placeholder="Search by name, description, or class..."
                class="dn-input !pl-9"
              />
            </div>
          </div>

          <div class="w-full sm:w-64">
            <label class="dn-label" for="project-mode-filter">Annotation mode</label>
            <select
              id="project-mode-filter"
              [ngModel]="selectedMode()"
              (ngModelChange)="selectedMode.set($event)"
              class="dn-select"
            >
              <option value="all">All modes</option>
              <option value="object_detection">Object Detection</option>
              <option value="image_segmentation">Image Segmentation</option>
              <option value="image_classification">Image Classification</option>
              <option value="keypoint_detection">Keypoint Detection</option>
            </select>
          </div>

          <div class="ml-auto flex items-center gap-2 pb-0.5">
            <span class="dn-chip">{{ filteredProjects().length }} shown</span>
          </div>
        </div>
      </section>

      @if (pageError()) {
        <div class="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300" role="alert">
          <div class="flex items-center gap-2">
            <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">error_outline</mat-icon>
            <span>{{ pageError() }}</span>
          </div>
          <button type="button" (click)="loadProjects()" class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs">
            <mat-icon class="!text-[16px] !h-4 !w-4">refresh</mat-icon>
            Retry
          </button>
        </div>
      }

      @if (feedbackMessage()) {
        <div class="mb-5 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300" role="status">
          <mat-icon class="!text-[18px] !h-[18px] !w-[18px] mt-0.5">check_circle</mat-icon>
          <span>{{ feedbackMessage() }}</span>
        </div>
      }

      @if (loading()) {
        <dn-loading-skeleton [count]="4" gridClass="grid-cols-1" />
      } @else if (!pageError() && filteredProjects().length === 0) {
        <dn-empty-state
          icon="workspaces"
          [title]="projects().length === 0 ? 'No projects yet' : 'No matching projects'"
          [description]="
            projects().length === 0
              ? (auth.isAdmin()
                  ? 'Create your first project to define label classes and start collecting annotated data.'
                  : 'No projects are available yet. When an admin creates one, you can request access here.')
              : 'Try adjusting your search or annotation mode filter.'
          "
          [actionLabel]="auth.isAdmin() && projects().length === 0 ? 'Create project' : ''"
          (actionClick)="openCreateModal()"
        />
      } @else if (!pageError()) {
        <div class="dn-card overflow-hidden">
          <div class="dn-table-wrap !border-0 !rounded-none">
            <table class="dn-table min-w-[860px]">
              <thead>
                <tr>
                  <th class="dn-th">Project</th>
                  <th class="dn-th">Mode &amp; Classes</th>
                  <th class="dn-th">Readiness</th>
                  <th class="dn-th">Access &amp; Owner</th>
                  <th class="dn-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (p of filteredProjects(); track p.id) {
                  <tr class="dn-tr group">
                    <!-- Project + Health Ring -->
                    <td class="dn-td max-w-[300px]">
                      <div class="flex items-center gap-3.5">
                        <div
                          class="relative flex h-11 w-11 shrink-0 items-center justify-center"
                          [title]="p.health?.summary || 'Project health score'"
                        >
                          <svg viewBox="0 0 56 56" class="h-11 w-11 -rotate-90">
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
                              [attr.stroke]="healthRingColor(p.health)"
                              stroke-width="5"
                              stroke-linecap="round"
                              [attr.stroke-dasharray]="ringCircumference"
                              [attr.stroke-dashoffset]="ringDashOffset(p.health?.readiness_score ?? 0)"
                              class="transition-all duration-500"
                            />
                          </svg>
                          <span class="absolute font-mono text-[10px] font-bold tracking-tight">
                            {{ p.health?.readiness_score ?? 0 }}%
                          </span>
                        </div>

                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            @if (p.my_access_status === 'approved') {
                              <button
                                type="button"
                                (click)="openProject(p)"
                                class="truncate text-left text-sm font-semibold tracking-tight text-[var(--dn-text)] hover:text-[var(--dn-accent)] transition-colors"
                                [title]="p.name"
                              >
                                {{ p.name }}
                              </button>
                            } @else {
                              <span class="truncate text-sm font-semibold tracking-tight" [title]="p.name">
                                {{ p.name }}
                              </span>
                            }
                            @if ((p.health?.dataset_versions ?? 0) > 0) {
                              <span class="dn-code !text-[10px] shrink-0">
                                {{ p.health?.dataset_versions }} export{{ p.health?.dataset_versions === 1 ? '' : 's' }}
                              </span>
                            }
                          </div>
                          <p class="dn-caption mt-0.5 truncate max-w-[230px]" [title]="p.description || 'No description provided.'">
                            {{ p.description || 'No description provided.' }}
                          </p>
                        </div>
                      </div>
                    </td>

                    <!-- Mode & Label Classes -->
                    <td class="dn-td max-w-[260px]">
                      <div class="space-y-1.5">
                        <span class="inline-block text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--dn-accent)]">
                          {{ formatMode(p.annotation_type) }}
                        </span>
                        <div class="flex flex-wrap gap-1">
                          @for (cls of p.classes.slice(0, 3); track cls.id) {
                            <span class="dn-chip dn-code !px-2 !py-0.5 !text-[10px]">
                              <span class="h-1.5 w-1.5 rounded-full shrink-0" [style.backgroundColor]="cls.color"></span>
                              {{ cls.name }}
                            </span>
                          } @empty {
                            <span class="dn-muted text-xs">No classes</span>
                          }
                          @if (p.classes.length > 3) {
                            <span class="dn-chip dn-code !px-2 !py-0.5 !text-[10px]">
                              +{{ p.classes.length - 3 }}
                            </span>
                          }
                        </div>
                      </div>
                    </td>

                    <!-- Readiness Meter & Stats -->
                    <td class="dn-td min-w-[210px]">
                      <div class="space-y-1.5 max-w-[230px]">
                        <div class="flex items-center justify-between gap-2">
                          <span
                            class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                            [class]="healthBadgeClasses(p.health)"
                          >
                            <span class="h-1.5 w-1.5 rounded-full" [style.backgroundColor]="healthRingColor(p.health)"></span>
                            {{ healthLabel(p.health) }}
                          </span>
                          <span class="font-mono text-[11px] text-[var(--dn-text-muted)]">
                            {{ p.health?.approved_items ?? 0 }}/{{ p.health?.total_items ?? 0 }} ready
                          </span>
                        </div>

                        <div class="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                          @if ((p.health?.total_items ?? 0) > 0) {
                            @if ((p.health?.approved_items ?? 0) > 0) {
                              <div
                                class="bg-emerald-500 transition-all duration-300"
                                [style.width.%]="segmentPercent(p.health?.approved_items, p.health?.total_items)"
                                [title]="'Approved for dataset: ' + p.health?.approved_items"
                              ></div>
                            }
                            @if (((p.health?.pending_label_review ?? 0) + (p.health?.pending_data_review ?? 0)) > 0) {
                              <div
                                class="bg-indigo-500 transition-all duration-300"
                                [style.width.%]="segmentPercent((p.health?.pending_label_review ?? 0) + (p.health?.pending_data_review ?? 0), p.health?.total_items)"
                                [title]="'In QA review: ' + ((p.health?.pending_label_review ?? 0) + (p.health?.pending_data_review ?? 0))"
                              ></div>
                            }
                            @if ((p.health?.ready_to_label ?? 0) > 0) {
                              <div
                                class="bg-amber-400 transition-all duration-300"
                                [style.width.%]="segmentPercent(p.health?.ready_to_label, p.health?.total_items)"
                                [title]="'Ready / in annotation: ' + p.health?.ready_to_label"
                              ></div>
                            }
                            @if ((p.health?.rejected_items ?? 0) > 0) {
                              <div
                                class="bg-rose-500 transition-all duration-300"
                                [style.width.%]="segmentPercent(p.health?.rejected_items, p.health?.total_items)"
                                [title]="'Rejected: ' + p.health?.rejected_items"
                              ></div>
                            }
                          }
                        </div>

                        <p class="font-mono text-[10px] text-[var(--dn-text-muted)]">
                          {{ p.health?.total_annotations ?? 0 }} labels · {{ p.health?.covered_classes ?? 0 }}/{{ p.classes.length }} classes active
                        </p>
                      </div>
                    </td>

                    <!-- Access & Owner -->
                    <td class="dn-td">
                      <div class="space-y-1.5">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <dn-status-badge
                            [label]="accessLabel(p.my_access_status)"
                            [tone]="accessTone(p.my_access_status)"
                          />
                          @if (auth.isAdmin() && p.pending_requests > 0) {
                            <span class="dn-chip !px-2 !py-0.5 !text-[10px] !bg-amber-500/10 !text-amber-700 dark:!text-amber-300 !border-amber-500/20">
                              {{ p.pending_requests }} pending
                            </span>
                          }
                        </div>
                        <p class="text-xs text-[var(--dn-text-muted)] flex items-center gap-1">
                          <span>{{ p.owner_name }}</span>
                          <span aria-hidden="true">·</span>
                          <span>{{ p.updated_at | relativeTime }}</span>
                        </p>
                      </div>
                    </td>

                    <!-- Actions -->
                    <td class="dn-td text-right">
                      <div class="inline-flex flex-wrap items-center justify-end gap-1.5">
                        @if (auth.isAdmin()) {
                          <a
                            [routerLink]="['/projects', p.id]"
                            [queryParams]="{ section: 'access' }"
                            class="dn-btn dn-btn-secondary !px-2.5 !py-1.5 !text-xs"
                            title="Grant or review collaborator access"
                          >
                            <mat-icon class="!text-[15px] !h-4 !w-4">group_add</mat-icon>
                            Access
                          </a>
                        }
                        @if (canDeleteProject(p)) {
                          <button
                            type="button"
                            (click)="confirmDeleteProject(p)"
                            class="dn-btn dn-btn-danger !px-2 !py-1.5 !text-xs"
                            aria-label="Delete project"
                            title="Delete project"
                          >
                            <mat-icon class="!text-[16px] !h-4 !w-4">delete_outline</mat-icon>
                          </button>
                        }
                        @if (p.my_access_status === 'approved') {
                          <button type="button" (click)="openProject(p)" class="dn-btn dn-btn-primary !px-3 !py-1.5 !text-xs">
                            @if (projectAccess.needsCodeUnlock(p)) {
                              <mat-icon class="!text-[15px] !h-4 !w-4">lock</mat-icon>
                            }
                            Open
                            <mat-icon class="!text-[16px] !h-4 !w-4">arrow_forward</mat-icon>
                          </button>
                        } @else if (p.my_access_status === 'pending') {
                          <span class="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300 px-2">
                            <mat-icon class="!text-[15px] !h-4 !w-4">hourglass_top</mat-icon>
                            Awaiting
                          </span>
                        } @else {
                          <button
                            type="button"
                            (click)="requestAccess(p.id)"
                            [disabled]="requestingId() === p.id"
                            class="dn-btn dn-btn-secondary !px-3 !py-1.5 !text-xs"
                          >
                            @if (requestingId() === p.id) {
                              Requesting...
                            } @else {
                              <mat-icon class="!text-[15px] !h-4 !w-4">lock_open</mat-icon>
                              Request
                            }
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>

    <dn-modal
      [open]="createModalOpen()"
      title="Create annotation project"
      subtitle="Set the project scope, annotation mode, and the initial label classes collaborators will use."
      (closed)="closeCreateModal()"
    >
      <form (ngSubmit)="submitCreateProject()" class="space-y-5">
        @if (modalError()) {
          <div class="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-700 dark:text-rose-300" role="alert">
            <mat-icon class="!text-[18px] !h-[18px] !w-[18px] mt-0.5">error_outline</mat-icon>
            <span>{{ modalError() }}</span>
          </div>
        }

        <div>
          <label class="dn-label" for="new-project-name">Project name <span class="text-rose-500">*</span></label>
          <input
            id="new-project-name"
            type="text"
            name="projectName"
            [(ngModel)]="newName"
            required
            placeholder="e.g., Autonomous Urban Detection"
            class="dn-input"
          />
        </div>

        <div>
          <label class="dn-label" for="new-project-mode">Annotation mode</label>
          <select id="new-project-mode" name="projectMode" [(ngModel)]="newMode" class="dn-select">
            <option value="object_detection">Object Detection (Bounding Boxes)</option>
            <option value="image_segmentation">Image Segmentation (Polygons)</option>
            <option value="image_classification">Image Classification (Labels)</option>
            <option value="keypoint_detection">Keypoint Detection (Landmarks)</option>
          </select>
          <p class="dn-help-text mt-1.5">Choose the labeling workflow this project's annotation studio will use.</p>
        </div>

        <div>
          <label class="dn-label" for="new-project-desc">Description</label>
          <textarea
            id="new-project-desc"
            name="projectDesc"
            [(ngModel)]="newDescription"
            rows="2"
            placeholder="Dataset scope and overall goals..."
            class="dn-textarea"
          ></textarea>
        </div>

        <div>
          <label class="dn-label" for="new-project-guidelines">
            Annotation Guidelines <span class="font-normal text-[var(--dn-text-subtle)]">(shown to collaborators in Overview)</span>
          </label>
          <textarea
            id="new-project-guidelines"
            name="projectGuidelines"
            [(ngModel)]="newGuidelines"
            rows="3"
            placeholder="Bounding box tightness, occlusion rules, edge cases... (You can also upload reference images after creating the project.)"
            class="dn-textarea"
          ></textarea>
        </div>

        <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
          <div class="flex items-center justify-between gap-3 mb-3">
            <div>
              <p class="text-sm font-medium text-slate-900 dark:text-slate-100">Label classes</p>
              <p class="dn-help-text mt-0.5">Define at least one class. You can add more after creation.</p>
            </div>
            <button type="button" (click)="addDraftClassRow()" class="dn-btn dn-btn-ghost !px-2.5 !py-1.5 !text-xs">
              <mat-icon class="!text-[16px] !h-4 !w-4">add</mat-icon>
              Add class
            </button>
          </div>
          <div class="space-y-2 max-h-52 overflow-y-auto pr-1">
            @for (cls of draftClasses; track $index; let i = $index) {
              <div class="flex items-center gap-2">
                <label class="sr-only" [attr.for]="'cls-color-' + i">Class color {{ i + 1 }}</label>
                <input
                  [id]="'cls-color-' + i"
                  type="color"
                  [name]="'clsColor' + i"
                  [(ngModel)]="cls.color"
                  class="h-10 w-11 rounded-lg border border-[var(--dn-border)] bg-[var(--dn-surface)] cursor-pointer p-1"
                />
                <label class="sr-only" [attr.for]="'cls-name-' + i">Class name {{ i + 1 }}</label>
                <input
                  [id]="'cls-name-' + i"
                  type="text"
                  [name]="'clsName' + i"
                  [(ngModel)]="cls.name"
                  required
                  placeholder="Class name (e.g., Car)"
                  class="dn-input !py-2"
                />
                <button
                  type="button"
                  (click)="removeDraftClassRow(i)"
                  [disabled]="draftClasses.length === 1"
                  class="dn-icon-btn hover:!text-rose-600 hover:!bg-rose-500/10 disabled:opacity-40 disabled:pointer-events-none"
                  [attr.aria-label]="'Remove class ' + (i + 1)"
                >
                  <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">delete</mat-icon>
                </button>
              </div>
            }
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-1">
          <button type="button" (click)="closeCreateModal()" class="dn-btn dn-btn-secondary">
            Cancel
          </button>
          <button type="submit" [disabled]="creating()" class="dn-btn dn-btn-primary">
            {{ creating() ? 'Creating...' : 'Create project' }}
          </button>
        </div>
      </form>
    </dn-modal>

    <dn-modal
      [open]="deleteTarget() !== null"
      title="Delete project"
      subtitle="This permanently removes the project, its label classes, uploaded images, and annotations."
      (closed)="closeDeleteModal()"
    >
      @if (deleteTarget(); as target) {
        <div class="space-y-4">
          <p class="text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to delete <strong class="text-slate-900 dark:text-white">{{ target.name }}</strong>?
          </p>
          <div class="flex justify-end gap-2">
            <button type="button" (click)="closeDeleteModal()" [disabled]="deleting()" class="dn-btn dn-btn-secondary">
              Cancel
            </button>
            <button type="button" (click)="executeDeleteProject()" [disabled]="deleting()" class="dn-btn dn-btn-danger">
              {{ deleting() ? 'Deleting...' : 'Delete project' }}
            </button>
          </div>
        </div>
      }
    </dn-modal>
  `,
})
export class ProjectsListComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly projectAccess = inject(ProjectAccessService);
  private readonly router = inject(Router);
  private readonly projectsService = inject(ProjectsService);
  private readonly toast = inject(ToastService);

  protected readonly loading = signal(true);
  protected readonly projects = signal<Project[]>([]);
  protected readonly searchTerm = signal('');
  protected readonly selectedMode = signal('all');
  protected readonly createModalOpen = signal(false);
  protected readonly creating = signal(false);
  protected readonly requestingId = signal<string | null>(null);
  protected readonly modalError = signal('');
  protected readonly feedbackMessage = signal('');
  protected readonly pageError = signal('');
  protected readonly deleteTarget = signal<Project | null>(null);
  protected readonly deleting = signal(false);

  protected newName = '';
  protected newDescription = '';
  protected newGuidelines = '';
  protected newMode: AnnotationMode = 'object_detection';
  protected draftClasses: DraftClassRow[] = [{ name: '', color: '#6366f1' }];
  protected readonly ringCircumference = 2 * Math.PI * 22;

  protected readonly filteredProjects = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const mode = this.selectedMode();
    return this.projects().filter((p) => {
      const matchesQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.classes.some((c) => c.name.toLowerCase().includes(q));
      const matchesMode = mode === 'all' || p.annotation_type === mode;
      return matchesQ && matchesMode;
    });
  });

  ngOnInit(): void {
    this.loadProjects();
  }

  protected loadProjects(): void {
    this.loading.set(true);
    this.pageError.set('');
    this.projectsService.listProjects().subscribe({
      next: (items) => {
        this.projects.set(items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.pageError.set('Projects could not be loaded. Check your connection and try again.');
      },
    });
  }

  protected openCreateModal(): void {
    this.modalError.set('');
    this.newName = '';
    this.newDescription = '';
    this.newGuidelines = '';
    this.newMode = 'object_detection';
    this.draftClasses = [{ name: '', color: '#6366f1' }];
    this.createModalOpen.set(true);
  }

  protected closeCreateModal(): void {
    if (this.creating()) return;
    this.createModalOpen.set(false);
  }

  protected addDraftClassRow(): void {
    const palette = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
    const color = palette[this.draftClasses.length % palette.length];
    this.draftClasses.push({ name: '', color });
  }

  protected removeDraftClassRow(index: number): void {
    if (this.draftClasses.length === 1) return;
    this.draftClasses.splice(index, 1);
  }

  protected submitCreateProject(): void {
    this.modalError.set('');
    const validClasses = this.draftClasses
      .map((c) => ({ name: c.name.trim(), color: c.color }))
      .filter((c) => c.name.length > 0);

    if (!this.newName.trim()) {
      this.modalError.set('Project name is required.');
      return;
    }
    if (validClasses.length === 0) {
      this.modalError.set('Define at least one label class.');
      return;
    }

    this.creating.set(true);
    this.projectsService
      .createProject({
        name: this.newName.trim(),
        description: this.newDescription.trim(),
        guidelines: this.newGuidelines.trim(),
        annotation_type: this.newMode,
        classes: validClasses,
      })
      .subscribe({
        next: (created) => {
          this.creating.set(false);
          this.createModalOpen.set(false);
          this.projects.update((prev) => [created, ...prev]);
          this.feedbackMessage.set(`Project "${created.name}" created with ${created.classes.length} class${created.classes.length === 1 ? '' : 'es'}.`);
          this.toast.success(`Project "${created.name}" created successfully.`);
        },
        error: (err) => {
          this.creating.set(false);
          const message = err?.error?.message || 'Failed to create project.';
          this.modalError.set(message);
          this.toast.error('Project creation failed.');
        },
      });
  }

  protected openProject(project: Project): void {
    this.projectAccess.openWithCodeCheck(project, () => {
      void this.router.navigate(['/projects', project.id]);
    });
  }

  protected requestAccess(projectId: string): void {
    this.feedbackMessage.set('');
    this.pageError.set('');
    this.requestingId.set(projectId);
    this.projectsService.requestAccess(projectId).subscribe({
      next: () => {
        this.requestingId.set(null);
        this.projects.update((prev) =>
          prev.map((p) => (p.id === projectId ? { ...p, my_access_status: 'pending' } : p)),
        );
        this.feedbackMessage.set('Access request submitted. An admin can review and approve your access.');
        this.toast.success('Access request submitted.');
      },
      error: (err) => {
        this.requestingId.set(null);
        const message = err?.error?.message || 'Access request could not be submitted.';
        this.pageError.set(message);
        this.toast.error('Access request failed.');
      },
    });
  }

  protected formatMode(mode: string): string {
    return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  protected canDeleteProject(project: Project): boolean {
    return this.auth.isAdmin();
  }

  protected confirmDeleteProject(project: Project): void {
    this.deleteTarget.set(project);
  }

  protected closeDeleteModal(): void {
    if (this.deleting()) return;
    this.deleteTarget.set(null);
  }

  protected executeDeleteProject(): void {
    const target = this.deleteTarget();
    if (!target || this.deleting()) return;
    this.deleting.set(true);
    this.pageError.set('');
    this.projectsService.deleteProject(target.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteTarget.set(null);
        this.projects.update((prev) => prev.filter((p) => p.id !== target.id));
        this.feedbackMessage.set(`Project "${target.name}" deleted.`);
        this.toast.success(`Project "${target.name}" deleted.`);
      },
      error: (err) => {
        this.deleting.set(false);
        this.pageError.set(err?.error?.message || 'Could not delete project.');
        this.toast.error('Project deletion failed.');
      },
    });
  }

  protected accessLabel(status: Project['my_access_status']): string {
    switch (status) {
      case 'approved':
        return 'Approved';
      case 'pending':
        return 'Pending access';
      case 'rejected':
        return 'Declined';
      default:
        return 'Access required';
    }
  }

  protected accessTone(status: Project['my_access_status']): 'success' | 'warning' | 'danger' | 'neutral' {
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

  protected ringDashOffset(score: number): number {
    const clamped = Math.max(0, Math.min(100, score));
    return this.ringCircumference * (1 - clamped / 100);
  }

  protected segmentPercent(part?: number, total?: number): number {
    if (!total || !part || total <= 0) return 0;
    return Math.max(0, Math.min(100, (part / total) * 100));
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

  protected healthBadgeClasses(health?: ProjectHealth): string {
    switch (health?.health_status) {
      case 'dataset_ready':
        return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
      case 'needs_attention':
        return 'bg-amber-500/10 text-amber-700 dark:text-amber-300';
      case 'in_progress':
        return 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300';
      default:
        return 'bg-slate-500/10 text-slate-600 dark:text-slate-300';
    }
  }
}

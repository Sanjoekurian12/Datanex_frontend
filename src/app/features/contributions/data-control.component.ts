import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { ApiClientService } from '../../core/services/api-client.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ItemTimelineModalComponent } from '../../shared/components/item-timeline-modal/item-timeline-modal.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { StatusTone } from '../../shared/models/dashboard.model';
import { DataItem, Project, UserSummary } from '../../shared/models/platform.model';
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
        <!-- Mobile Card Ledger -->
        <div class="space-y-3 md:hidden">
          @for (item of items(); track item.id) {
            <article class="dn-card p-3.5 space-y-3">
              <div class="flex items-start justify-between gap-3">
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
          <div class="dn-table-wrap">
            <table class="dn-table">
              <thead>
                <tr>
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
                  <tr class="dn-tr">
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
      case 'unannotated':
      case 'in_annotation':
        return 'info';
      default:
        return 'neutral';
    }
  }
}

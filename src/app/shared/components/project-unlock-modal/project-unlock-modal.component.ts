import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ProjectAccessService } from '../../../core/services/project-access.service';
import { ToastService } from '../../../core/services/toast.service';
import { ProjectsService } from '../../../features/projects/projects.service';
import { ModalComponent } from '../modal/modal.component';

@Component({
  selector: 'dn-project-unlock-modal',
  standalone: true,
  imports: [FormsModule, MatIconModule, ModalComponent],
  template: `
    <dn-modal
      [open]="projectAccess.pendingChallenge() !== null"
      [title]="'Unlock ' + (projectAccess.pendingChallenge()?.projectName || 'Project')"
      subtitle="Enter the permanent 4-digit access code assigned by your project administrator to access permitted screens and actions."
      (closed)="close()"
    >
      <form (ngSubmit)="submit()" class="space-y-4">
        @if (errorMessage()) {
          <div class="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300" role="alert">
            <mat-icon class="!text-[17px] !h-[17px] !w-[17px] shrink-0 mt-0.5">error_outline</mat-icon>
            <span>{{ errorMessage() }}</span>
          </div>
        }

        <div class="rounded-xl border border-[var(--dn-border)] bg-[var(--dn-surface-subtle)] p-4">
          <div class="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
            <mat-icon class="!text-[16px] !h-4 !w-4">vpn_key</mat-icon>
            <span>Permanent 4-Digit Collaborator Code</span>
          </div>
          <p class="dn-caption mt-1">
            Validated directly against this project's membership record before loading project data or annotations.
          </p>
        </div>

        <div>
          <label class="dn-label" for="modal-project-access-code">4-Digit Access Code</label>
          <input
            id="modal-project-access-code"
            type="text"
            inputmode="numeric"
            maxlength="4"
            name="accessCode"
            [(ngModel)]="accessCode"
            required
            autocomplete="off"
            placeholder="••••"
            class="dn-input text-center font-mono text-2xl font-bold tracking-[0.55em]"
          />
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button type="button" (click)="close()" [disabled]="verifying()" class="dn-btn dn-btn-secondary">
            Cancel
          </button>
          <button type="submit" [disabled]="verifying()" class="dn-btn dn-btn-primary">
            <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">lock_open</mat-icon>
            {{ verifying() ? 'Verifying...' : 'Unlock project' }}
          </button>
        </div>
      </form>
    </dn-modal>
  `,
})
export class ProjectUnlockModalComponent {
  protected readonly projectAccess = inject(ProjectAccessService);
  private readonly projectsService = inject(ProjectsService);
  private readonly toast = inject(ToastService);

  protected readonly verifying = signal(false);
  protected readonly errorMessage = signal('');
  protected accessCode = '';

  constructor() {
    effect(() => {
      const challenge = this.projectAccess.pendingChallenge();
      if (challenge) {
        this.accessCode = '';
        this.errorMessage.set('');
        this.verifying.set(false);
      }
    });
  }

  protected close(): void {
    if (this.verifying()) return;
    this.projectAccess.dismissChallenge();
  }

  protected submit(): void {
    const challenge = this.projectAccess.pendingChallenge();
    if (!challenge) return;

    const code = this.accessCode.trim();
    if (!/^\d{4}$/.test(code)) {
      this.errorMessage.set('Please enter a valid 4-digit numeric access code.');
      return;
    }

    this.errorMessage.set('');
    this.verifying.set(true);
    this.projectsService.verifyAccessCode(challenge.projectId, code).subscribe({
      next: (res) => {
        this.verifying.set(false);
        this.toast.success(`Unlocked ${res.project_name || challenge.projectName}`);
        this.projectAccess.completeChallenge(challenge.projectId, res.unlock_token);
      },
      error: (err) => {
        this.verifying.set(false);
        this.errorMessage.set(err?.error?.message || 'Invalid 4-digit project access code.');
      },
    });
  }
}

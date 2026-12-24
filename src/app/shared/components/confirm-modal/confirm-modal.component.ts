import { Component, HostListener, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';

@Component({
  selector: 'dn-confirm-modal',
  standalone: true,
  imports: [MatIconModule],
  template: `
    @if (dialog.state(); as cfg) {
      <div
        class="dn-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        (click)="dialog.cancel()"
      >
        <div
          class="dn-card dn-card-elevated dn-slide-up w-full max-w-md overflow-hidden shadow-[var(--dn-shadow-lg)]"
          role="alertdialog"
          aria-modal="true"
          [attr.aria-label]="cfg.title"
          (click)="$event.stopPropagation()"
        >
          <div class="p-6">
            <div class="flex items-start gap-3.5">
              <div
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                [class.bg-rose-500/15]="cfg.tone !== 'primary'"
                [class.text-rose-600]="cfg.tone !== 'primary'"
                [class.dark:text-rose-400]="cfg.tone !== 'primary'"
                [class.bg-indigo-500/15]="cfg.tone === 'primary'"
                [class.text-indigo-600]="cfg.tone === 'primary'"
                [class.dark:text-indigo-300]="cfg.tone === 'primary'"
              >
                <mat-icon class="!text-[22px] !h-[22px] !w-[22px]">
                  {{ cfg.tone === 'primary' ? 'help_outline' : 'warning_amber' }}
                </mat-icon>
              </div>
              <div class="min-w-0 flex-1">
                <h3 class="text-base font-semibold tracking-tight">{{ cfg.title }}</h3>
                <p class="dn-caption mt-1.5 leading-relaxed">{{ cfg.message }}</p>
              </div>
            </div>

            <div class="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                (click)="dialog.cancel()"
                class="dn-btn dn-btn-secondary"
              >
                {{ cfg.cancelLabel || 'Cancel' }}
              </button>
              <button
                type="button"
                (click)="dialog.accept()"
                class="dn-btn"
                [class.dn-btn-danger]="cfg.tone !== 'primary'"
                [class.dn-btn-primary]="cfg.tone === 'primary'"
              >
                <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">
                  {{ cfg.tone === 'primary' ? 'check' : 'delete_outline' }}
                </mat-icon>
                {{ cfg.confirmLabel || 'Delete' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmModalComponent {
  protected readonly dialog = inject(ConfirmDialogService);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.dialog.state()) {
      this.dialog.cancel();
    }
  }
}

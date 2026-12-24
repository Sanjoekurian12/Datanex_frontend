import { Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'dn-toast-container',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <div class="pointer-events-none fixed right-4 top-4 z-[100] flex w-[min(92vw,360px)] flex-col gap-2">
      @for (t of toast.toasts(); track t.id) {
        <div
          class="dn-card dn-card-elevated pointer-events-auto flex items-start gap-3 border-l-4 p-3 shadow-[var(--dn-shadow-md)]"
          [class.border-l-emerald-500]="t.type === 'success'"
          [class.border-l-rose-500]="t.type === 'error'"
          [class.border-l-indigo-500]="t.type === 'info'"
        >
          <mat-icon
            class="!text-[18px] !h-[18px] !w-[18px] mt-0.5"
            [class.text-emerald-500]="t.type === 'success'"
            [class.text-rose-500]="t.type === 'error'"
            [class.text-indigo-500]="t.type === 'info'"
          >
            {{ t.type === 'success' ? 'check_circle' : t.type === 'error' ? 'error' : 'info' }}
          </mat-icon>
          <p class="flex-1 text-xs leading-relaxed">{{ t.message }}</p>
          <button type="button" (click)="toast.dismiss(t.id)" class="dn-icon-btn !h-7 !w-7 !border-0 !bg-transparent" aria-label="Dismiss notification">
            <mat-icon class="!text-[16px] !h-4 !w-4">close</mat-icon>
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  protected readonly toast = inject(ToastService);
}

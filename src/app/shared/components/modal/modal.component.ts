import { Component, HostListener, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'dn-modal',
  standalone: true,
  imports: [MatIconModule],
  template: `
    @if (open()) {
      <div
        class="dn-fade-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 p-2 sm:p-4 backdrop-blur-sm"
        (click)="closed.emit()"
      >
        <div
          class="dn-card dn-card-elevated dn-slide-up flex max-h-[92dvh] w-full flex-col overflow-hidden shadow-[var(--dn-shadow-lg)]"
          [class.max-w-lg]="size() === 'md'"
          [class.max-w-3xl]="size() === 'lg'"
          [class.max-w-5xl]="size() === 'xl'"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="title()"
          (click)="$event.stopPropagation()"
        >
          <div class="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--dn-border)] px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-4">
            <div class="min-w-0">
              <h3 class="text-sm sm:text-base font-semibold tracking-tight break-words">{{ title() }}</h3>
              @if (subtitle()) {
                <p class="dn-caption mt-1 break-words">{{ subtitle() }}</p>
              }
            </div>
            <button type="button" (click)="closed.emit()" class="dn-icon-btn shrink-0" aria-label="Close modal">
              <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">close</mat-icon>
            </button>
          </div>
          <div class="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            <ng-content />
          </div>
        </div>
      </div>
    }
  `,
})
export class ModalComponent {
  readonly open = input.required<boolean>();
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly size = input<'md' | 'lg' | 'xl'>('md');
  readonly closed = output<void>();

  @HostListener('document:keydown.escape')
  protected handleEscape(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }
}

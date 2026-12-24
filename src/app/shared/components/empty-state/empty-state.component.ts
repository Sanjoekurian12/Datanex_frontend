import { Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'dn-empty-state',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <div class="dn-card dn-card-elevated px-6 py-14 text-center flex flex-col items-center justify-center">
      <div class="relative mb-5 flex h-14 w-14 items-center justify-center">
        <span class="absolute inset-0 rounded-2xl bg-indigo-500/10 blur-md" aria-hidden="true"></span>
        <span class="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
          <mat-icon class="!text-[24px] !h-6 !w-6">{{ icon() }}</mat-icon>
        </span>
      </div>
      <h3 class="text-base font-semibold tracking-tight">{{ title() }}</h3>
      <p class="dn-caption mt-2 max-w-md text-sm">{{ description() }}</p>
      @if (actionLabel()) {
        <button type="button" (click)="actionClick.emit()" class="dn-btn dn-btn-primary mt-6">
          <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">arrow_forward</mat-icon>
          {{ actionLabel() }}
        </button>
      }
    </div>
  `,
})
export class EmptyStateComponent {
  readonly icon = input<string>('inbox');
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly actionLabel = input<string>('');
  readonly actionClick = output<void>();
}

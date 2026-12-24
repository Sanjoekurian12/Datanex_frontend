import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StatMetric } from '../../models/dashboard.model';

@Component({
  selector: 'dn-stat-card',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <article class="dn-card dn-card-interactive p-5 flex min-h-[9.5rem] flex-col justify-between gap-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--dn-text-muted)]">
            {{ metric().label }}
          </p>
          <p class="dn-data-value mt-2.5 text-[1.75rem] font-bold leading-none tracking-tight">
            {{ metric().value.toLocaleString() }}
          </p>
        </div>
        <div [class]="iconBoxClass()" aria-hidden="true">
          <mat-icon class="!text-[20px] !h-5 !w-5">{{ metric().icon }}</mat-icon>
        </div>
      </div>

      <div class="flex items-center justify-between gap-2 border-t border-[var(--dn-border)] pt-3">
        <span [class]="deltaClass()" class="inline-flex items-center gap-1.5 truncate text-xs">
          @if (metric().trend === 'up' || metric().trend === 'down') {
            <mat-icon class="!text-[15px] !h-[15px] !w-[15px]">
              {{ metric().trend === 'up' ? 'trending_up' : 'trending_down' }}
            </mat-icon>
          }
          <span class="truncate">{{ metric().delta }}</span>
        </span>
        <span class="dn-chip shrink-0">Live</span>
      </div>
    </article>
  `,
})
export class StatCardComponent {
  readonly metric = input.required<StatMetric>();

  protected iconBoxClass(): string {
    const base = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border';
    switch (this.metric().accent) {
      case 'cyan':
        return `${base} bg-cyan-500/10 text-cyan-600 border-cyan-500/20 dark:text-cyan-300`;
      case 'emerald':
        return `${base} bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-300`;
      case 'amber':
        return `${base} bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-300`;
      case 'violet':
        return `${base} bg-violet-500/10 text-violet-600 border-violet-500/20 dark:text-violet-300`;
      case 'rose':
        return `${base} bg-rose-500/10 text-rose-600 border-rose-500/20 dark:text-rose-300`;
      default:
        return `${base} bg-indigo-500/10 text-indigo-600 border-indigo-500/20 dark:text-indigo-300`;
    }
  }

  protected deltaClass(): string {
    switch (this.metric().trend) {
      case 'up':
        return 'font-semibold text-emerald-600 dark:text-emerald-400';
      case 'down':
        return 'font-semibold text-amber-600 dark:text-amber-400';
      default:
        return 'font-medium text-[var(--dn-text-muted)]';
    }
  }
}

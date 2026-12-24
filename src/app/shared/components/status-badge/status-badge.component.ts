import { Component, input } from '@angular/core';
import { StatusTone } from '../../models/dashboard.model';

@Component({
  selector: 'dn-status-badge',
  standalone: true,
  template: `
    <span [class]="badgeClasses()">
      @if (dot()) {
        <span [class]="dotClasses()" aria-hidden="true"></span>
      }
      <span>{{ label() }}</span>
    </span>
  `,
})
export class StatusBadgeComponent {
  readonly label = input.required<string>();
  readonly tone = input<StatusTone>('neutral');
  readonly dot = input<boolean>(true);

  protected badgeClasses(): string {
    const base =
      'dn-chip font-semibold tracking-normal normal-case ring-1 ring-inset whitespace-nowrap';
    switch (this.tone()) {
      case 'success':
        return `${base} bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300`;
      case 'warning':
        return `${base} bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-300`;
      case 'danger':
        return `${base} bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-300`;
      case 'info':
        return `${base} bg-indigo-500/10 text-indigo-700 ring-indigo-500/25 dark:text-indigo-300`;
      default:
        return `${base} bg-slate-500/10 text-slate-700 ring-slate-500/25 dark:text-slate-300`;
    }
  }

  protected dotClasses(): string {
    const base = 'h-1.5 w-1.5 shrink-0 rounded-full';
    switch (this.tone()) {
      case 'success':
        return `${base} bg-emerald-500`;
      case 'warning':
        return `${base} bg-amber-500`;
      case 'danger':
        return `${base} bg-rose-500`;
      case 'info':
        return `${base} bg-indigo-500`;
      default:
        return `${base} bg-slate-400`;
    }
  }
}

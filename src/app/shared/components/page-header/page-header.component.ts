import { Component, input } from '@angular/core';

@Component({
  selector: 'dn-page-header',
  standalone: true,
  template: `
    <div class="dn-slide-up mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div class="min-w-0">
        @if (eyebrow()) {
          <p class="dn-eyebrow">{{ eyebrow() }}</p>
        }
        <h1 class="mt-1 text-xl font-bold leading-tight tracking-tight break-words sm:mt-1.5 sm:text-2xl lg:text-[1.75rem]">
          {{ title() }}
        </h1>
        @if (subtitle()) {
          <p class="dn-caption mt-1.5 max-w-3xl text-xs sm:mt-2 sm:text-sm">{{ subtitle() }}</p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2 sm:gap-2.5">
        <ng-content />
      </div>
    </div>
  `,
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly eyebrow = input<string>('');
}

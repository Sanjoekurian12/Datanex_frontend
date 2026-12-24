import { Component, input } from '@angular/core';

@Component({
  selector: 'dn-loading-skeleton',
  standalone: true,
  template: `
    <div class="grid gap-4" [class]="gridClass()" aria-busy="true" aria-label="Loading content">
      @for (item of items(); track item) {
        <div class="dn-card p-5 space-y-3">
          <div class="flex items-center justify-between">
            <div class="dn-skeleton h-3 w-24"></div>
            <div class="dn-skeleton h-8 w-8 rounded-lg"></div>
          </div>
          <div class="dn-skeleton h-7 w-20"></div>
          <div class="dn-skeleton h-3 w-36"></div>
        </div>
      }
    </div>
  `,
})
export class LoadingSkeletonComponent {
  readonly count = input<number>(3);
  readonly gridClass = input<string>('grid-cols-1 md:grid-cols-3');

  protected items(): number[] {
    return Array.from({ length: this.count() }, (_, i) => i);
  }
}

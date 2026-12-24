import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'dn-auth-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, MatIconModule],
  template: `
    <div class="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[var(--dn-bg)]">
      <div class="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-slate-950 text-white p-10 flex-col justify-between">
        <div
          class="pointer-events-none absolute inset-0 opacity-40"
          style="background: radial-gradient(circle at 20% 20%, #4f46e5 0%, transparent 50%), radial-gradient(circle at 80% 80%, #06b6d4 0%, transparent 45%);"
        ></div>

        <div class="relative z-10 flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 font-bold tracking-tight">
            DX
          </div>
          <div>
            <span class="text-lg font-semibold tracking-tight">DATANEX</span>
            <p class="text-xs text-slate-400">Where Data Meets Intelligence.</p>
          </div>
        </div>

        <div class="relative z-10 space-y-6 max-w-md">
          <span class="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-indigo-200 border border-white/10">
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
            Collaborative ML Data Infrastructure
          </span>
          <h1 class="text-3xl font-semibold tracking-tight leading-tight">
            Curate, annotate, and ship production-grade vision datasets.
          </h1>
          <p class="text-sm text-slate-300 leading-relaxed">
            Unify dataset contributors, annotation teams, quality reviewers, and versioned exports across YOLO, COCO, and Pascal VOC pipelines.
          </p>
          <div class="grid grid-cols-3 gap-3 pt-2">
            <div class="rounded-xl bg-white/5 border border-white/10 p-3">
              <p class="text-lg font-semibold">148k+</p>
              <p class="text-[11px] text-slate-400">Verified Assets</p>
            </div>
            <div class="rounded-xl bg-white/5 border border-white/10 p-3">
              <p class="text-lg font-semibold">99.1%</p>
              <p class="text-[11px] text-slate-400">Review IoU</p>
            </div>
            <div class="rounded-xl bg-white/5 border border-white/10 p-3">
              <p class="text-lg font-semibold">4 Modes</p>
              <p class="text-[11px] text-slate-400">CV Pipelines</p>
            </div>
          </div>
        </div>

        <div class="relative z-10 flex items-center justify-between text-xs text-slate-400">
          <span>DATANEX Foundation v0.1</span>
          <a routerLink="/dashboard" class="text-indigo-300 hover:text-indigo-200 transition-colors">
            Preview Workspace →
          </a>
        </div>
      </div>

      <div class="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10">
        <div class="flex items-center justify-between">
          <div class="flex lg:hidden items-center gap-2.5">
            <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white text-sm font-bold">
              DX
            </div>
            <div>
              <span class="font-semibold text-slate-900 dark:text-white">DATANEX</span>
              <p class="text-[11px] text-slate-500 dark:text-slate-400">Where Data Meets Intelligence.</p>
            </div>
          </div>

          <button
            type="button"
            (click)="theme.toggle()"
            class="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <mat-icon class="!text-[16px] !h-4 !w-4">
              {{ theme.mode() === 'dark' ? 'light_mode' : 'dark_mode' }}
            </mat-icon>
            {{ theme.mode() === 'dark' ? 'Light' : 'Dark' }}
          </button>
        </div>

        <div class="mx-auto w-full max-w-md py-8">
          <router-outlet />
        </div>

        <p class="text-center text-xs text-slate-400 dark:text-slate-500">
          Phase 1 UI Foundation — Authentication connects to <code class="font-mono">/api/v1/auth</code> in Phase 2.
        </p>
      </div>
    </div>
  `,
})
export class AuthLayoutComponent {
  protected readonly theme = inject(ThemeService);
}

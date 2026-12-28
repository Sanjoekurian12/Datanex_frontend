import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../auth.service';
import { HealthService } from '../../services/health.service';
import { ToastService } from '../../services/toast.service';
import { extractApiError } from '../../../shared/models/api-response.model';

@Component({
  selector: 'dn-landing-auth',
  standalone: true,
  imports: [FormsModule, MatIconModule],
  template: `
    <div
      (mousemove)="onViewportMove($event)"
      class="relative min-h-dvh w-full overflow-x-clip overflow-y-auto bg-[#050a24] text-slate-900 flex flex-col justify-between"
    >
      <!-- Classic DATANEX Backdrop Layer -->
      <div
        class="pointer-events-none absolute inset-0 bg-cover bg-no-repeat bg-[position:center_top] lg:bg-[position:left_center]"
        style="background-image: url('assets/datanex-login-bg.jpg');"
      ></div>

      <!-- Atmospheric subtle scrim + interactive cursor-following aurora blended into the artwork -->
      <div class="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#050a24]/70 via-[#050a24]/50 to-[#050a24]/90 lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-[#050a24]/50"></div>
      <div
        class="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-[440px] w-[440px] rounded-full opacity-35 blur-3xl transition-transform duration-300 ease-out"
        [style.left.%]="pointerX()"
        [style.top.%]="pointerY()"
        style="background: radial-gradient(circle, rgba(34,211,238,0.28) 0%, rgba(59,130,246,0.22) 45%, rgba(124,58,237,0.14) 75%, transparent 100%);"
      ></div>
      <div class="pointer-events-none absolute inset-0 overflow-hidden">
        @for (dot of ambientDots; track dot.id) {
          <span
            class="dn-ambient-dot absolute rounded-full bg-cyan-300/70"
            [style.left.%]="dot.x"
            [style.top.%]="dot.y"
            [style.width.px]="dot.size"
            [style.height.px]="dot.size"
            [style.animation-delay.s]="dot.delay"
          ></span>
        }
      </div>

      <!-- Calm, Unhurried Workspace Transition Loader Overlay -->
      @if (workspaceLoader() !== 'idle') {
        <div
          class="dn-loader-fade fixed inset-0 z-[120] flex items-center justify-center bg-[#050a24]/82 px-6 backdrop-blur-md"
          role="status"
          aria-live="polite"
        >
          <div class="w-full max-w-sm rounded-3xl border border-white/15 bg-[#091234]/95 p-8 text-center text-white shadow-[0_32px_90px_-15px_rgba(0,0,0,0.9)]">
            <div class="relative mx-auto flex h-24 w-24 items-center justify-center">
              <span class="dn-orbit-outer absolute inset-0 rounded-full border-2 border-cyan-400/25 border-t-cyan-400"></span>
              <span class="dn-orbit-inner absolute inset-2.5 rounded-full border-2 border-violet-400/25 border-b-violet-400"></span>
              <img
                src="assets/datanex-icon.png"
                alt="DATANEX"
                class="dn-slow-breathe relative h-11 w-auto object-contain"
              />
            </div>

            <h2 class="mt-5 text-lg font-extrabold tracking-tight">
              DATA<span class="bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400 bg-clip-text text-transparent">NEX</span>
            </h2>
            <p class="mt-1.5 text-xs font-medium text-slate-300">{{ loaderMessage() }}</p>

            <div class="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                class="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 transition-all duration-[1150ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                [style.width.%]="loaderProgress()"
              ></div>
            </div>
            <p class="mt-2 font-mono text-[10px] tracking-widest text-slate-400 uppercase">
              {{ workspaceLoader() === 'preparing' ? 'Entering Workspace' : 'Connecting Securely' }}
            </p>
          </div>
        </div>
      }

      <!-- Toasts -->
      <div class="fixed top-4 right-4 z-[100] w-[min(92vw,340px)]">
        @for (t of toast.toasts(); track t.id) {
          <div class="mb-2 rounded-xl border border-white/15 bg-slate-900/95 shadow-xl p-3 flex items-start gap-2.5 text-white">
            <mat-icon class="!text-[18px] !h-[18px] !w-[18px] mt-0.5 text-cyan-300">info</mat-icon>
            <span class="flex-1 text-xs text-slate-200">{{ t.message }}</span>
            <button type="button" (click)="toast.dismiss(t.id)" class="text-slate-400 hover:text-white">
              <mat-icon class="!text-[16px] !h-4 !w-4">close</mat-icon>
            </button>
          </div>
        }
      </div>

      <!-- Top-right minimal live status indicator -->
      <header class="relative z-20 flex w-full items-center justify-between gap-2 px-4 pt-3.5 sm:px-6 sm:pt-5 lg:justify-end">
        <div class="flex items-center gap-2 lg:hidden">
          <img src="assets/datanex-icon.png" alt="DATANEX" class="h-7 sm:h-8 w-auto object-contain shrink-0" />
          <span class="text-sm sm:text-base font-extrabold tracking-tight text-white">
            DATA<span class="bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400 bg-clip-text text-transparent">NEX</span>
          </span>
        </div>

        <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div class="flex items-center gap-1.5 sm:gap-2 rounded-full border border-white/15 bg-[#070f33]/75 px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] text-slate-200 backdrop-blur-md">
            <span
              class="h-2 w-2 rounded-full shrink-0"
              [class.animate-pulse]="health.state().checking"
              [class.bg-emerald-400]="!health.state().checking && health.state().apiOnline && health.state().dbOnline"
              [class.bg-amber-400]="health.state().checking || !(health.state().apiOnline && health.state().dbOnline)"
            ></span>
            <span>
              {{ health.state().apiOnline && health.state().dbOnline ? 'Online' : health.state().checking ? 'Checking...' : 'Offline' }}
            </span>
            <button type="button" (click)="refreshHealthSmooth()" class="ml-0.5 text-slate-400 hover:text-white" aria-label="Recheck backend health">
              <mat-icon class="!text-[14px] !h-3.5 !w-3.5" [class.dn-slow-spin]="cardBarActive()">refresh</mat-icon>
            </button>
          </div>
        </div>
      </header>

      <!-- Main Viewport: Right-aligned crisp white card proportioned to match the DATANEX showcase -->
      <main class="relative z-10 flex flex-1 items-center justify-center px-3.5 py-5 sm:px-8 sm:py-6 lg:justify-end lg:pr-10 xl:pr-16 2xl:pr-24">
        <div class="relative w-full max-w-[480px] lg:max-w-[540px]">
          <div class="dn-card-halo pointer-events-none absolute -inset-4 rounded-[40px] opacity-65 blur-2xl transition-all duration-500"></div>
          <section class="dn-card-enter relative overflow-hidden w-full lg:min-h-[610px] flex flex-col justify-center rounded-3xl sm:rounded-[32px] bg-white/[0.96] px-5 py-6 sm:px-11 sm:py-11 shadow-[0_32px_90px_-18px_rgba(3,7,30,0.85)] ring-1 ring-white/70 backdrop-blur-xl transition-all duration-300">
            @if (cardBarActive() || submitting()) {
              <div class="pointer-events-none absolute inset-x-0 top-0 h-1 overflow-hidden bg-slate-100">
                <div class="dn-top-loader h-full w-1/2 rounded-full bg-gradient-to-r from-[#06b6d4] via-[#2563eb] to-[#7c3aed]"></div>
              </div>
            }
            <!-- Brand Header -->
            <div class="text-center mb-5 sm:mb-6">
              <div class="relative mx-auto inline-flex items-center justify-center">
                <img
                  src="assets/datanex-icon.png"
                  alt="DATANEX Logo"
                  class="mx-auto h-12 sm:h-16 w-auto object-contain drop-shadow-sm transition-transform duration-300 hover:scale-105"
                  [class.dn-logo-pop]="logoBurst()"
                />
              </div>
              <h1 class="mt-2.5 sm:mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                DATA<span class="bg-gradient-to-r from-[#06b6d4] via-[#2563eb] to-[#7c3aed] bg-clip-text text-transparent">NEX</span>
              </h1>
              <p class="mt-1 text-xs sm:text-sm font-medium text-slate-500">Where Data Meets Intelligence.</p>
            </div>

            <!-- Interactive Sliding Tab Switcher -->
            <div class="relative mb-6 grid grid-cols-2 rounded-2xl bg-slate-100/90 p-1 ring-1 ring-slate-200/80">
              <span
                class="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-gradient-to-r from-[#0ea5e9] via-[#2563eb] to-[#7c3aed] shadow-md shadow-blue-600/25 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                [style.transform]="tab() === 'register' ? 'translateX(100%)' : 'translateX(0%)'"
              ></span>
              <button
                type="button"
                (click)="switchTab('login')"
                class="relative z-10 rounded-xl py-2.5 text-sm font-semibold transition-colors duration-200"
                [class.text-white]="tab() === 'login'"
                [class.text-slate-600]="tab() !== 'login'"
                [class.hover:text-slate-900]="tab() !== 'login'"
              >
                Sign In
              </button>
              <button
                type="button"
                (click)="switchTab('register')"
                class="relative z-10 rounded-xl py-2.5 text-sm font-semibold transition-colors duration-200"
                [class.text-white]="tab() === 'register'"
                [class.text-slate-600]="tab() !== 'register'"
                [class.hover:text-slate-900]="tab() !== 'register'"
              >
                Create Account
              </button>
            </div>

          @if (errorMessage()) {
            <div class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2" role="alert">
              <mat-icon class="!text-[16px] !h-4 !w-4 shrink-0 mt-0.5 text-rose-500">error_outline</mat-icon>
              <span>{{ errorMessage() }}</span>
            </div>
          }

          @if (infoMessage()) {
            <div class="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-700 flex items-start gap-2" role="status">
              <mat-icon class="!text-[16px] !h-4 !w-4 shrink-0 mt-0.5 text-indigo-500">info</mat-icon>
              <span>{{ infoMessage() }}</span>
            </div>
          }

          @if (tab() === 'login') {
            @if (!otpStep()) {
              <form (ngSubmit)="submitLogin()" class="dn-form-backward space-y-5">
                <div>
                  <label class="block text-sm font-semibold text-slate-700 mb-2" for="login-email">Email Address</label>
                  <div class="relative">
                    <mat-icon class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 !text-[19px] !h-[19px] !w-[19px] text-slate-400">
                      mail
                    </mat-icon>
                    <input
                      id="login-email"
                      type="email"
                      name="loginEmail"
                      [(ngModel)]="loginEmail"
                      required
                      autocomplete="email"
                      placeholder="name@datanex.ai"
                      class="w-full rounded-xl border border-slate-200 bg-slate-50/75 py-3.5 pl-11 pr-4 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label class="block text-sm font-semibold text-slate-700 mb-2" for="login-password">Password</label>
                  <div class="relative">
                    <mat-icon class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 !text-[19px] !h-[19px] !w-[19px] text-slate-400">
                      lock
                    </mat-icon>
                    <input
                      id="login-password"
                      [type]="showPassword() ? 'text' : 'password'"
                      name="loginPassword"
                      [(ngModel)]="loginPassword"
                      required
                      autocomplete="current-password"
                      placeholder="••••••••"
                      class="w-full rounded-xl border border-slate-200 bg-slate-50/75 py-3.5 pl-11 pr-11 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
                    />
                    <button
                      type="button"
                      (click)="showPassword.update((v) => !v)"
                      class="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label="Toggle password visibility"
                    >
                      <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
                    </button>
                  </div>
                </div>

                <div class="flex items-center justify-between text-sm pt-0.5">
                  <label class="inline-flex items-center gap-2 cursor-pointer text-slate-600 select-none">
                    <input
                      type="checkbox"
                      name="rememberMe"
                      [(ngModel)]="rememberMe"
                      class="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    (click)="onForgotPassword()"
                    class="font-semibold text-violet-600 hover:text-violet-700 transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  [disabled]="submitting()"
                  class="dn-cta-btn relative overflow-hidden mt-3 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0ea5e9] via-[#2563eb] to-[#7c3aed] px-5 py-3.5 text-base font-semibold text-white shadow-lg shadow-blue-600/30 transition-all hover:brightness-105 active:scale-[0.985] disabled:opacity-50"
                >
                  @if (submitting()) {
                    <mat-icon class="dn-slow-spin !text-[20px] !h-5 !w-5">progress_activity</mat-icon>
                    <span>Generating OTP...</span>
                  } @else {
                    <span>Continue with OTP</span>
                    <mat-icon class="!text-[19px] !h-[19px] !w-[19px] transition-transform duration-200 group-hover:translate-x-0.5">arrow_forward</mat-icon>
                  }
                </button>

                <p class="pt-4 text-center text-sm text-slate-500 border-t border-slate-100">
                  Don't have an account?
                  <button
                    type="button"
                    (click)="switchTab('register')"
                    class="group ml-1 inline-flex items-center gap-1 font-semibold text-violet-600 hover:text-violet-700 transition-colors"
                  >
                    <span>Create account</span>
                    <mat-icon class="!text-[15px] !h-4 !w-4 transition-transform duration-200 group-hover:translate-x-0.5">chevron_right</mat-icon>
                  </button>
                </p>
              </form>
            } @else {
              <form (ngSubmit)="submitOtp()" class="dn-form-forward space-y-5">
                <div class="rounded-2xl border border-blue-100 bg-gradient-to-r from-cyan-50/80 via-blue-50/70 to-violet-50/80 px-4 py-3.5">
                  <div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
                    <mat-icon class="!text-[16px] !h-4 !w-4">verified_user</mat-icon>
                    <span>Two-Step OTP Verification</span>
                  </div>
                  <p class="mt-1 text-xs text-slate-600 leading-relaxed">
                    Enter the 6-digit OTP issued for
                    <span class="font-semibold text-slate-900">{{ otpEmail() }}</span>.
                  </p>
                </div>

                <div>
                  <label class="block text-sm font-semibold text-slate-700 mb-2" for="login-otp">6-Digit OTP Code</label>
                  <div class="relative">
                    <mat-icon class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 !text-[19px] !h-[19px] !w-[19px] text-slate-400">
                      pin
                    </mat-icon>
                    <input
                      id="login-otp"
                      type="text"
                      inputmode="numeric"
                      maxlength="6"
                      name="otpCode"
                      [(ngModel)]="otpCode"
                      required
                      autocomplete="one-time-code"
                      placeholder="••••••"
                      class="w-full rounded-xl border border-slate-200 bg-slate-50/75 py-3.5 pl-11 pr-4 text-center font-mono text-xl font-bold tracking-[0.45em] text-slate-900 placeholder:tracking-[0.35em] placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  [disabled]="submitting()"
                  class="dn-cta-btn relative overflow-hidden w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0ea5e9] via-[#2563eb] to-[#7c3aed] px-5 py-3.5 text-base font-semibold text-white shadow-lg shadow-blue-600/30 transition-all hover:brightness-105 active:scale-[0.985] disabled:opacity-50"
                >
                  @if (submitting()) {
                    <mat-icon class="dn-slow-spin !text-[20px] !h-5 !w-5">progress_activity</mat-icon>
                    <span>Verifying OTP...</span>
                  } @else {
                    <span>Verify &amp; Sign In</span>
                    <mat-icon class="!text-[19px] !h-[19px] !w-[19px]">login</mat-icon>
                  }
                </button>

                <div class="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                  <button
                    type="button"
                    (click)="cancelOtpStep()"
                    [disabled]="submitting()"
                    class="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-800 transition-colors disabled:opacity-50"
                  >
                    <mat-icon class="!text-[16px] !h-4 !w-4">arrow_back</mat-icon>
                    <span>Back to Sign In</span>
                  </button>
                  <button
                    type="button"
                    (click)="requestNewOtp()"
                    [disabled]="resendingOtp() || submitting()"
                    class="inline-flex items-center gap-1.5 font-semibold text-violet-600 hover:text-violet-700 transition-colors disabled:opacity-50"
                  >
                    <mat-icon class="!text-[15px] !h-4 !w-4" [class.dn-slow-spin]="resendingOtp()">refresh</mat-icon>
                    <span>{{ resendingOtp() ? 'Generating...' : 'Generate New OTP' }}</span>
                  </button>
                </div>
              </form>
            }
          } @else {
            <form (ngSubmit)="submitRegister()" class="dn-form-forward space-y-3.5">
              <div class="text-center pb-1">
                <p class="text-sm font-semibold text-slate-900">Create Collaborator Account</p>
                <p class="text-[11px] text-slate-500 mt-0.5">All new accounts join as Collaborators; admins manage role promotions.</p>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1" for="reg-fullname">Full Name</label>
                  <input
                    id="reg-fullname"
                    type="text"
                    name="regFullName"
                    [(ngModel)]="regFullName"
                    required
                    placeholder="Ada Lovelace"
                    class="w-full rounded-xl border border-slate-200 bg-slate-50/75 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1" for="reg-username">Username</label>
                  <input
                    id="reg-username"
                    type="text"
                    name="regUsername"
                    [(ngModel)]="regUsername"
                    required
                    placeholder="ada.lovelace"
                    class="w-full rounded-xl border border-slate-200 bg-slate-50/75 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1" for="reg-email">Email Address</label>
                <div class="relative">
                  <mat-icon class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 !text-[17px] !h-[17px] !w-[17px] text-slate-400">
                    mail
                  </mat-icon>
                  <input
                    id="reg-email"
                    type="email"
                    name="regEmail"
                    [(ngModel)]="regEmail"
                    required
                    placeholder="ada@datanex.ai"
                    class="w-full rounded-xl border border-slate-200 bg-slate-50/75 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1" for="reg-password">Password</label>
                <div class="relative">
                  <mat-icon class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 !text-[17px] !h-[17px] !w-[17px] text-slate-400">
                    lock
                  </mat-icon>
                  <input
                    id="reg-password"
                    [type]="showPassword() ? 'text' : 'password'"
                    name="regPassword"
                    [(ngModel)]="regPassword"
                    required
                    minlength="6"
                    placeholder="Min 6 characters"
                    class="w-full rounded-xl border border-slate-200 bg-slate-50/75 py-2 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                  <button
                    type="button"
                    (click)="showPassword.update((v) => !v)"
                    class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label="Toggle password visibility"
                  >
                    <mat-icon class="!text-[17px] !h-[17px] !w-[17px]">{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                [disabled]="submitting()"
                class="dn-cta-btn relative overflow-hidden mt-1 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0ea5e9] via-[#2563eb] to-[#7c3aed] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition-all hover:brightness-105 active:scale-[0.985] disabled:opacity-50"
              >
                @if (submitting()) {
                  <mat-icon class="dn-slow-spin !text-[18px] !h-[18px] !w-[18px]">progress_activity</mat-icon>
                  <span>Creating account...</span>
                } @else {
                  <span>Create Account</span>
                  <mat-icon class="!text-[18px] !h-[18px] !w-[18px]">arrow_forward</mat-icon>
                }
              </button>

              <p class="pt-3 text-center text-xs text-slate-500 border-t border-slate-100">
                Already have an account?
                <button
                  type="button"
                  (click)="switchTab('login')"
                  class="group ml-1 inline-flex items-center gap-1 font-semibold text-violet-600 hover:text-violet-700 transition-colors"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4 transition-transform duration-200 group-hover:-translate-x-0.5">chevron_left</mat-icon>
                  <span>Sign in</span>
                </button>
              </p>
            </form>
          }
          </section>
        </div>
      </main>

      <div class="relative z-10 h-4"></div>
    </div>
  `,
  styles: [`
    .dn-card-enter {
      animation: dnCardEnter 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .dn-card-halo {
      background: conic-gradient(
        from 140deg,
        rgba(34, 211, 238, 0.35),
        rgba(37, 99, 235, 0.32),
        rgba(124, 58, 237, 0.38),
        rgba(34, 211, 238, 0.35)
      );
      animation: dnHaloPulse 6s ease-in-out infinite alternate;
    }

    .dn-ambient-dot {
      animation: dnDotFloat 4.8s ease-in-out infinite;
    }

    .dn-logo-pop {
      animation: dnLogoPop 420ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .dn-form-forward {
      animation: dnSwitchForward 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .dn-form-backward {
      animation: dnSwitchBackward 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .dn-cta-btn::after {
      content: '';
      position: absolute;
      inset: 0;
      transform: translateX(-100%);
      background: linear-gradient(105deg, transparent 25%, rgba(255, 255, 255, 0.28) 50%, transparent 75%);
      transition: transform 650ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .dn-cta-btn:hover:not(:disabled)::after {
      transform: translateX(100%);
    }

    .dn-loader-fade {
      animation: dnLoaderFade 360ms ease-out both;
    }

    .dn-orbit-outer {
      animation: dnOrbitSlow 2.8s linear infinite;
    }

    .dn-orbit-inner {
      animation: dnOrbitSlow 4.2s linear infinite reverse;
    }

    .dn-slow-breathe {
      animation: dnSlowBreathe 2.6s ease-in-out infinite;
    }

    .dn-slow-spin {
      animation: dnOrbitSlow 2s linear infinite;
    }

    .dn-top-loader {
      animation: dnTopLoaderSweep 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }

    @keyframes dnLoaderFade {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes dnOrbitSlow {
      to { transform: rotate(360deg); }
    }

    @keyframes dnSlowBreathe {
      0%, 100% { transform: scale(0.95); opacity: 0.92; }
      50% { transform: scale(1.04); opacity: 1; }
    }

    @keyframes dnTopLoaderSweep {
      0% { transform: translateX(-100%); }
      100% { transform: translateX(250%); }
    }

    @keyframes dnCardEnter {
      from {
        opacity: 0;
        transform: translateY(18px) scale(0.975);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    @keyframes dnHaloPulse {
      0% { opacity: 0.42; transform: scale(0.985); }
      100% { opacity: 0.68; transform: scale(1.015); }
    }

    @keyframes dnDotFloat {
      0%, 100% { opacity: 0.2; transform: translateY(0) scale(0.85); }
      50% { opacity: 0.8; transform: translateY(-8px) scale(1.25); }
    }

    @keyframes dnLogoPop {
      0% { transform: scale(0.88) rotate(-4deg); }
      60% { transform: scale(1.08) rotate(2deg); }
      100% { transform: scale(1) rotate(0deg); }
    }

    @keyframes dnSwitchForward {
      from {
        opacity: 0;
        transform: translateX(22px) scale(0.985);
      }
      to {
        opacity: 1;
        transform: translateX(0) scale(1);
      }
    }

    @keyframes dnSwitchBackward {
      from {
        opacity: 0;
        transform: translateX(-22px) scale(0.985);
      }
      to {
        opacity: 1;
        transform: translateX(0) scale(1);
      }
    }
  `],
})
export class LandingAuthComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly health = inject(HealthService);
  protected readonly toast = inject(ToastService);

  protected readonly tab = signal<'login' | 'register'>('login');
  protected readonly otpStep = signal(false);
  protected readonly challengeToken = signal('');
  protected readonly otpEmail = signal('');
  protected readonly resendingOtp = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly submitting = signal(false);
  protected readonly logoBurst = signal(false);
  protected readonly cardBarActive = signal(false);
  protected readonly workspaceLoader = signal<'idle' | 'authenticating' | 'preparing'>('idle');
  protected readonly loaderMessage = signal('Verifying credentials...');
  protected readonly loaderProgress = signal(15);
  protected readonly pointerX = signal(55);
  protected readonly pointerY = signal(45);
  protected readonly errorMessage = signal('');
  protected readonly infoMessage = signal('');

  private barTimer: ReturnType<typeof setTimeout> | null = null;
  private transitionTimers: Array<ReturnType<typeof setTimeout>> = [];

  protected readonly ambientDots = Array.from({ length: 14 }, (_, i) => ({
    id: i,
    x: (i * 19 + 7) % 94,
    y: (i * 23 + 11) % 88,
    size: (i % 3) + 2,
    delay: Number(((i % 6) * 0.65).toFixed(2)),
  }));

  protected loginEmail = '';
  protected loginPassword = '';
  protected otpCode = '';
  protected rememberMe = true;

  protected regFullName = '';
  protected regUsername = '';
  protected regEmail = '';
  protected regPassword = '';

  ngOnInit(): void {
    this.health.refresh();
    try {
      const remembered = localStorage.getItem('datanex_remember_email');
      if (remembered) this.loginEmail = remembered;
    } catch {
      // ignore storage failures
    }
    if (this.route.snapshot.data['initialTab'] === 'register') {
      this.tab.set('register');
    }
  }

  ngOnDestroy(): void {
    if (this.barTimer) clearTimeout(this.barTimer);
    this.clearTransitionTimers();
  }

  protected switchTab(next: 'login' | 'register'): void {
    if (this.tab() === next) return;
    this.pulseCardLoader();
    this.tab.set(next);
    this.otpStep.set(false);
    this.challengeToken.set('');
    this.otpEmail.set('');
    this.otpCode = '';
    this.errorMessage.set('');
    this.infoMessage.set('');
    this.logoBurst.set(false);
    queueMicrotask(() => this.logoBurst.set(true));
  }

  protected refreshHealthSmooth(): void {
    this.pulseCardLoader();
    this.health.refresh();
  }

  protected onViewportMove(event: MouseEvent): void {
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointerX.set(Math.round(((event.clientX - rect.left) / rect.width) * 100));
    this.pointerY.set(Math.round(((event.clientY - rect.top) / rect.height) * 100));
  }

  protected onForgotPassword(): void {
    this.pulseCardLoader();
    this.infoMessage.set('Contact your workspace Administrator to reset your account password.');
  }

  protected submitLogin(): void {
    this.errorMessage.set('');
    this.infoMessage.set('');
    if (!this.loginEmail.trim() || !this.loginPassword) {
      this.errorMessage.set('Please enter your email and password.');
      return;
    }

    try {
      if (this.rememberMe) {
        localStorage.setItem('datanex_remember_email', this.loginEmail.trim());
      } else {
        localStorage.removeItem('datanex_remember_email');
      }
    } catch {
      // ignore storage failures
    }

    this.submitting.set(true);
    this.pulseCardLoader();
    this.auth.login(this.loginEmail.trim(), this.loginPassword).subscribe({
      next: (res) => {
        this.submitting.set(false);
        const challenge = res.data;
        if (!challenge?.challenge_token) {
          this.errorMessage.set('Unable to initialize OTP verification challenge.');
          return;
        }
        this.challengeToken.set(challenge.challenge_token);
        this.otpEmail.set(challenge.email || this.loginEmail.trim());
        this.otpCode = '';
        this.otpStep.set(true);
        this.infoMessage.set(
          `A 6-digit verification code has been generated for ${this.otpEmail()}. Enter the code below to finish signing in.`,
        );
        this.toast.info('6-digit OTP generated for your account.');
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.message || 'Unable to sign in. Check your credentials.');
        this.toast.error('Sign in failed.');
      },
    });
  }

  protected submitOtp(): void {
    this.errorMessage.set('');
    const code = this.otpCode.trim();
    if (!/^\d{6}$/.test(code)) {
      this.errorMessage.set('Please enter the 6-digit numeric OTP code.');
      return;
    }
    this.submitting.set(true);
    this.startWorkspaceLoader('Verifying OTP code...');
    this.auth.verifyOtp(this.challengeToken(), code).subscribe({
      next: () => {
        this.completeWorkspaceTransition('Signed in successfully. Welcome back!');
      },
      error: (err) => {
        this.abortWorkspaceLoader();
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.message || 'Invalid or expired OTP code.');
        this.toast.error('OTP verification failed.');
      },
    });
  }

  protected requestNewOtp(): void {
    if (!this.challengeToken() || this.resendingOtp()) return;
    this.errorMessage.set('');
    this.resendingOtp.set(true);
    this.pulseCardLoader();
    this.auth.resendOtp(this.challengeToken()).subscribe({
      next: (res) => {
        this.resendingOtp.set(false);
        if (res.data?.challenge_token) {
          this.challengeToken.set(res.data.challenge_token);
        }
        this.otpCode = '';
        this.infoMessage.set(`A new 6-digit verification code has been generated for ${this.otpEmail()}.`);
        this.toast.info('New OTP generated.');
      },
      error: (err) => {
        this.resendingOtp.set(false);
        this.errorMessage.set(err?.error?.message || 'Failed to generate a new OTP. Please sign in again.');
        this.toast.error('Could not regenerate OTP.');
      },
    });
  }

  protected cancelOtpStep(): void {
    this.pulseCardLoader();
    this.otpStep.set(false);
    this.challengeToken.set('');
    this.otpEmail.set('');
    this.otpCode = '';
    this.errorMessage.set('');
    this.infoMessage.set('');
  }

  protected submitRegister(): void {
    this.errorMessage.set('');
    this.infoMessage.set('');
    if (!this.regFullName.trim() || !this.regUsername.trim() || !this.regEmail.trim() || this.regPassword.length < 6) {
      this.errorMessage.set('All fields are required and password must be at least 6 characters.');
      return;
    }

    this.submitting.set(true);
    this.startWorkspaceLoader('Creating collaborator account...');
    this.auth
      .register({
        full_name: this.regFullName.trim(),
        username: this.regUsername.trim(),
        email: this.regEmail.trim(),
        password: this.regPassword,
      })
      .subscribe({
        next: () => {
          this.completeWorkspaceTransition('Account created. Your collaborator workspace is ready.');
        },
        error: (err) => {
          this.abortWorkspaceLoader();
          this.submitting.set(false);
          const apiErr = extractApiError(err);
          const detail = Array.isArray(apiErr.details) ? apiErr.details[0]?.message : undefined;
          this.errorMessage.set(detail || apiErr.message || 'Registration failed. Please verify your details.');
          this.toast.error('Registration failed.');
        },
      });
  }

  private pulseCardLoader(): void {
    if (this.barTimer) clearTimeout(this.barTimer);
    this.cardBarActive.set(true);
    this.barTimer = setTimeout(() => this.cardBarActive.set(false), 750);
  }

  private startWorkspaceLoader(initialText: string): void {
    this.clearTransitionTimers();
    this.workspaceLoader.set('authenticating');
    this.loaderMessage.set(initialText);
    this.loaderProgress.set(16);
    this.transitionTimers.push(
      setTimeout(() => {
        if (this.workspaceLoader() !== 'idle') {
          this.loaderProgress.set(52);
        }
      }, 120),
    );
  }

  private completeWorkspaceTransition(toastMsg: string): void {
    this.workspaceLoader.set('preparing');
    this.loaderMessage.set('Preparing your DATANEX workspace...');
    this.transitionTimers.push(
      setTimeout(() => this.loaderProgress.set(100), 150),
      setTimeout(() => {
        this.submitting.set(false);
        this.workspaceLoader.set('idle');
        this.toast.success(toastMsg);
        void this.router.navigate(['/dashboard']);
      }, 1350),
    );
  }

  private abortWorkspaceLoader(): void {
    this.clearTransitionTimers();
    this.workspaceLoader.set('idle');
    this.loaderProgress.set(16);
  }

  private clearTransitionTimers(): void {
    for (const timer of this.transitionTimers) {
      clearTimeout(timer);
    }
    this.transitionTimers = [];
  }
}

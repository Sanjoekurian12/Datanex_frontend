import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription, firstValueFrom, interval } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ApiClientService } from './api-client.service';
import { AppNotification, NotificationListResponse } from '../../shared/models/platform.model';

const POPUP_DURATION_MS = 3000;
const POLL_INTERVAL_MS = 5000;

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly api = inject(ApiClientService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly notifications = signal<AppNotification[]>([]);
  readonly unreadCount = signal<number>(0);
  readonly loading = signal<boolean>(false);
  readonly activePopup = signal<AppNotification | null>(null);
  readonly hasUnread = computed(() => this.unreadCount() > 0);

  private readonly poppedIds = new Set<string>();
  private readonly popupQueue: AppNotification[] = [];
  private popupTimer: ReturnType<typeof setTimeout> | null = null;
  private pollSub: Subscription | null = null;
  private activeUserId: string | null = null;

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      if (!user) {
        this.resetState();
        return;
      }
      if (this.activeUserId !== user.id) {
        this.resetState();
        this.activeUserId = user.id;
        this.startPolling();
        void this.refresh();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.stopPolling();
      this.clearPopupTimer();
    });
  }

  async refresh(): Promise<void> {
    if (!this.auth.isAuthenticated()) {
      return;
    }
    this.loading.set(true);
    try {
      const res = await firstValueFrom(this.api.get<NotificationListResponse>('/notifications'));
      if (res.success && res.data) {
        const list = res.data.items ?? [];
        this.notifications.set(list);
        this.unreadCount.set(res.data.unread_count ?? 0);
        this.enqueueFreshPopups(list);
      }
    } catch {
      // Keep polling quietly; transient network interruptions should not spam errors.
    } finally {
      this.loading.set(false);
    }
  }

  async markRead(notificationId: string): Promise<void> {
    const existing = this.notifications().find((n) => n.id === notificationId);
    if (!existing || existing.is_read) {
      return;
    }
    const nowIso = new Date().toISOString();
    this.notifications.update((list) =>
      list.map((n) => (n.id === notificationId ? { ...n, is_read: true, read_at: nowIso } : n)),
    );
    this.unreadCount.update((c) => Math.max(0, c - 1));
    if (this.activePopup()?.id === notificationId) {
      this.activePopup.update((cur) => (cur ? { ...cur, is_read: true, read_at: nowIso } : null));
    }

    try {
      await firstValueFrom(this.api.patch<AppNotification>(`/notifications/${notificationId}/read`, {}));
    } catch {
      void this.refresh();
    }
  }

  async markAllRead(): Promise<void> {
    if (this.unreadCount() === 0) {
      return;
    }
    const nowIso = new Date().toISOString();
    this.notifications.update((list) => list.map((n) => ({ ...n, is_read: true, read_at: n.read_at ?? nowIso })));
    this.unreadCount.set(0);
    this.popupQueue.length = 0;
    try {
      await firstValueFrom(this.api.post('/notifications/read-all', {}));
    } catch {
      void this.refresh();
    }
  }

  async openNotification(n: AppNotification): Promise<void> {
    if (!n.is_read) {
      await this.markRead(n.id);
    }
    if (this.activePopup()?.id === n.id) {
      this.dismissPopup();
    }
    const target = (n.action_url || '').trim();
    if (target) {
      await this.router.navigateByUrl(target);
    }
  }

  dismissPopup(): void {
    this.clearPopupTimer();
    this.activePopup.set(null);
    this.showNextQueuedPopup();
  }

  private startPolling(): void {
    this.stopPolling();
    this.pollSub = interval(POLL_INTERVAL_MS).subscribe(() => {
      if (this.auth.isAuthenticated()) {
        void this.refresh();
      }
    });
  }

  private stopPolling(): void {
    this.pollSub?.unsubscribe();
    this.pollSub = null;
  }

  private resetState(): void {
    this.stopPolling();
    this.clearPopupTimer();
    this.activeUserId = null;
    this.notifications.set([]);
    this.unreadCount.set(0);
    this.activePopup.set(null);
    this.popupQueue.length = 0;
    this.poppedIds.clear();
  }

  private enqueueFreshPopups(list: AppNotification[]): void {
    const freshUnread = list.filter((n) => !n.is_read && !this.poppedIds.has(n.id));
    if (freshUnread.length === 0) {
      return;
    }

    // Newest first in API response; mark older unpopped unread items as popped if many arrived at once,
    // keeping up to 3 recent popups queued so the user is never flooded.
    const toQueue = freshUnread.slice(0, 3).reverse();
    for (const item of freshUnread) {
      this.poppedIds.add(item.id);
    }
    for (const item of toQueue) {
      this.popupQueue.push(item);
    }
    if (!this.activePopup()) {
      this.showNextQueuedPopup();
    }
  }

  private showNextQueuedPopup(): void {
    if (this.activePopup() || this.popupQueue.length === 0) {
      return;
    }
    const next = this.popupQueue.shift() ?? null;
    if (!next) {
      return;
    }
    this.clearPopupTimer();
    this.activePopup.set(next);
    this.popupTimer = setTimeout(() => {
      this.activePopup.set(null);
      this.popupTimer = null;
      this.showNextQueuedPopup();
    }, POPUP_DURATION_MS);
  }

  private clearPopupTimer(): void {
    if (this.popupTimer) {
      clearTimeout(this.popupTimer);
      this.popupTimer = null;
    }
  }
}

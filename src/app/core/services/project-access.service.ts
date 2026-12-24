import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { Project } from '../../shared/models/platform.model';

export interface ProjectUnlockChallenge {
  projectId: string;
  projectName: string;
  onUnlocked?: () => void;
}

@Injectable({ providedIn: 'root' })
export class ProjectAccessService {
  private readonly auth = inject(AuthService);
  private readonly unlockedMap = signal<Record<string, string>>({});

  readonly pendingChallenge = signal<ProjectUnlockChallenge | null>(null);
  readonly unlockedIds = computed(() => Object.keys(this.unlockedMap()));

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      if (!user?.id) {
        this.unlockedMap.set({});
        this.pendingChallenge.set(null);
        return;
      }
      this.unlockedMap.set(this.readFromSession(user.id));
    });
  }

  isUnlocked(projectId: string | undefined | null): boolean {
    if (!projectId) return false;
    if (this.auth.isAdmin()) return true;
    return Boolean(this.unlockedMap()[projectId]);
  }

  needsCodeUnlock(project: Pick<Project, 'id' | 'my_access_status' | 'my_project_role' | 'requires_access_code'>): boolean {
    if (this.auth.isAdmin() || project.my_project_role === 'admin') {
      return false;
    }
    if (project.my_access_status !== 'approved') {
      return false;
    }
    return !this.isUnlocked(project.id);
  }

  storeUnlock(projectId: string, token: string): void {
    const userId = this.auth.currentUser()?.id;
    const next = { ...this.unlockedMap(), [projectId]: token };
    this.unlockedMap.set(next);
    if (userId) {
      this.writeToSession(userId, next);
    }
  }

  lockProject(projectId: string): void {
    const userId = this.auth.currentUser()?.id;
    const next = { ...this.unlockedMap() };
    delete next[projectId];
    this.unlockedMap.set(next);
    if (userId) {
      this.writeToSession(userId, next);
    }
  }

  headerValue(): string {
    const tokens = Object.values(this.unlockedMap()).filter(Boolean);
    return tokens.join(',');
  }

  requestUnlock(projectId: string, projectName: string, onUnlocked?: () => void): void {
    if (this.isUnlocked(projectId)) {
      onUnlocked?.();
      return;
    }
    this.pendingChallenge.set({ projectId, projectName, onUnlocked });
  }

  openWithCodeCheck(
    project: Pick<Project, 'id' | 'name' | 'my_access_status' | 'my_project_role' | 'requires_access_code'>,
    onAllowed: () => void,
  ): void {
    if (!this.needsCodeUnlock(project)) {
      onAllowed();
      return;
    }
    this.pendingChallenge.set({
      projectId: project.id,
      projectName: project.name,
      onUnlocked: onAllowed,
    });
  }

  dismissChallenge(): void {
    this.pendingChallenge.set(null);
  }

  completeChallenge(projectId: string, token: string): void {
    this.storeUnlock(projectId, token);
    const cb = this.pendingChallenge()?.onUnlocked;
    this.pendingChallenge.set(null);
    cb?.();
  }

  private storageKey(userId: string): string {
    return `datanex_project_unlocks:${userId}`;
  }

  private readFromSession(userId: string): Record<string, string> {
    try {
      const raw = sessionStorage.getItem(this.storageKey(userId));
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, string>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  private writeToSession(userId: string, value: Record<string, string>): void {
    try {
      sessionStorage.setItem(this.storageKey(userId), JSON.stringify(value));
    } catch {
      // ignore storage failures
    }
  }
}

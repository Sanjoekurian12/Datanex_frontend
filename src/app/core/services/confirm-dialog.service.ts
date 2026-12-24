import { Injectable, signal } from '@angular/core';

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
}

export interface ActiveConfirmDialog extends ConfirmDialogOptions {
  onConfirm: () => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmDialogService {
  readonly state = signal<ActiveConfirmDialog | null>(null);

  confirm(options: ConfirmDialogOptions, onConfirm: () => void): void {
    this.state.set({
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      tone: 'danger',
      ...options,
      onConfirm,
    });
  }

  cancel(): void {
    this.state.set(null);
  }

  accept(): void {
    const active = this.state();
    this.state.set(null);
    active?.onConfirm();
  }
}

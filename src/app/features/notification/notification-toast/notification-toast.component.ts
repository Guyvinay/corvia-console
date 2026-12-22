import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { AppNotification } from '../../../core/models/notification.model';
import { NotificationService } from '../../../core/services/notification.service';

export interface ToastItem {
  id: string;
  notification: AppNotification;
  totalMs: number;
  remainingMs: number;
  progress: number;
  isPaused: boolean;
  intervalRef?: any;
}

@Component({
  selector: 'app-notification-toast',
  standalone: true,
  imports: [CommonModule, MatIconModule, MatButtonModule],
  templateUrl: './notification-toast.component.html',
  styleUrls: ['./notification-toast.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationToastComponent implements OnInit, OnDestroy {
  toasts: ToastItem[] = [];
  private readonly DEFAULT_DURATION_MS = 10000; // 10 seconds auto-dismiss
  private readonly TICK_MS = 100;
  private destroy$ = new Subject<void>();

  constructor(
    private notificationService: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.notificationService.toast$
      .pipe(takeUntil(this.destroy$))
      .subscribe((notif: AppNotification) => {
        this.addToast(notif);
      });
  }

  ngOnDestroy(): void {
    this.toasts.forEach(t => clearInterval(t.intervalRef));
    this.destroy$.next();
    this.destroy$.complete();
  }

  addToast(notification: AppNotification): void {
    // If notification already has an active toast, remove old one first
    this.dismiss(notification.notificationId);

    const toast: ToastItem = {
      id: notification.notificationId,
      notification,
      totalMs: this.DEFAULT_DURATION_MS,
      remainingMs: this.DEFAULT_DURATION_MS,
      progress: 100,
      isPaused: false,
    };

    toast.intervalRef = setInterval(() => {
      if (!toast.isPaused) {
        toast.remainingMs -= this.TICK_MS;
        toast.progress = Math.max(0, (toast.remainingMs / toast.totalMs) * 100);
        if (toast.remainingMs <= 0) {
          this.dismiss(toast.id);
        }
        this.cdr.markForCheck();
      }
    }, this.TICK_MS);

    // Keep max 4 toasts visible at a time
    if (this.toasts.length >= 4) {
      const oldest = this.toasts[this.toasts.length - 1];
      this.dismiss(oldest.id);
    }

    this.toasts.unshift(toast);
    this.cdr.markForCheck();
  }

  dismiss(id: string, event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    const idx = this.toasts.findIndex(t => t.id === id);
    if (idx !== -1) {
      clearInterval(this.toasts[idx].intervalRef);
      this.toasts.splice(idx, 1);
      this.cdr.markForCheck();
    }
  }

  dismissAll(event?: MouseEvent): void {
    if (event) event.stopPropagation();
    this.toasts.forEach(t => clearInterval(t.intervalRef));
    this.toasts = [];
    this.cdr.markForCheck();
  }

  pause(toast: ToastItem): void {
    toast.isPaused = true;
  }

  resume(toast: ToastItem): void {
    toast.isPaused = false;
  }

  onToastClick(toast: ToastItem): void {
    const n = toast.notification;
    this.notificationService.markRead(n.notificationId);
    this.dismiss(toast.id);

    if (n.actionUrl) {
      this.router.navigateByUrl(n.actionUrl);
    } else {
      this.router.navigate(['/notifications']);
    }
  }

  trackById(_: number, toast: ToastItem): string {
    return toast.id;
  }

  getIconName(type: string): string {
    const t = (type || '').toUpperCase();
    if (t.includes('SECURITY') || t.includes('HEALTH') || t.includes('ALERT') || t.includes('DEGRADED')) {
      return 'shield_alert';
    }
    if (t.includes('ANNOUNCEMENT')) return 'campaign';
    if (t.includes('MESSAGE')) return 'chat_bubble';
    if (t.includes('WORKFLOW') || t.includes('TASK')) return 'task_alt';
    if (t.includes('AUTH')) return 'lock';
    return 'notifications';
  }

  getEventTag(type: string): string {
    const t = (type || '').toUpperCase();
    if (t.includes('AI_HEALTH')) return 'AI HEALTH ALERT';
    if (t.includes('SECURITY')) return 'SECURITY ALERT';
    if (t.includes('ANNOUNCEMENT')) return 'ANNOUNCEMENT';
    if (t.includes('MESSAGE')) return 'MESSAGE';
    if (t.includes('WORKFLOW')) return 'WORKFLOW';
    return t.replace(/_/g, ' ') || 'NOTIFICATION';
  }

  getBadgeClass(type: string): string {
    const t = (type || '').toUpperCase();
    if (t.includes('SECURITY') || t.includes('HEALTH') || t.includes('ALERT') || t.includes('DEGRADED')) {
      return 'toast-badge--danger';
    }
    if (t.includes('ANNOUNCEMENT')) return 'toast-badge--info';
    if (t.includes('WORKFLOW')) return 'toast-badge--workflow';
    return 'toast-badge--default';
  }

  getAvatarClass(type: string): string {
    const t = (type || '').toUpperCase();
    if (t.includes('SECURITY') || t.includes('HEALTH') || t.includes('ALERT') || t.includes('DEGRADED')) {
      return 'toast-card__avatar--danger';
    }
    if (t.includes('ANNOUNCEMENT')) return 'toast-card__avatar--info';
    if (t.includes('WORKFLOW')) return 'toast-card__avatar--workflow';
    return 'toast-card__avatar--default';
  }
}

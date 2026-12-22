import {
  Component, OnInit, OnDestroy,
  ChangeDetectionStrategy, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject } from 'rxjs';

import { NotificationCenterService } from '../services/notification-center.service';
import {
  Notification, NotificationFilter, NotificationStatus,
  NOTIFICATION_EVENT_META, PRIORITY_META,
} from '../notification-center.models';

type TabFilter = 'ALL' | NotificationStatus;

@Component({
  selector: 'app-notification-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterModule, FormsModule,
    MatIconModule, MatMenuModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule, MatTooltipModule,
  ],
  templateUrl: './notification-list.component.html',
  styleUrls: ['./notification-list.component.scss'],
})
export class NotificationListComponent implements OnInit, OnDestroy {

  notifications: Notification[] = [];
  loading          = true;
  total            = 0;
  totalAlertsCount = 0;
  unreadCount      = 0;
  page             = 0;
  readonly size    = 30;

  // Search filter
  searchQuery   = '';

  readonly tabs: { label: string; value: TabFilter }[] = [
    { label: 'All',      value: 'ALL'      },
    { label: 'Unread',   value: 'UNREAD'   },
    { label: 'Read',     value: 'READ'     },
    { label: 'Archived', value: 'ARCHIVED' },
  ];

  activeTab: TabFilter = 'ALL';
  expandedId: string | null = null;

  readonly eventMeta    = NOTIFICATION_EVENT_META;
  readonly priorityMeta = PRIORITY_META;

  private destroy$ = new Subject<void>();

  constructor(
    private svc:         NotificationCenterService,
    private snackBar:    MatSnackBar,
    private router:      Router,
    private cdr:         ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.loadOverviewCounts();
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadOverviewCounts(): void {
    this.svc.getNotifications({ status: 'ALL', page: 0, size: 1 }).subscribe({
      next: r => {
        this.totalAlertsCount = r.totalElements;
        this.unreadCount      = r.unreadCount;
        this.cdr.markForCheck();
      },
    });
  }

  selectTab(tab: TabFilter): void {
    this.activeTab = tab;
    this.page = 0;
    this.searchQuery = '';
    this.load();
  }

  get filteredNotifications(): Notification[] {
    if (!this.searchQuery || !this.searchQuery.trim()) return this.notifications;
    const q = this.searchQuery.toLowerCase().trim();
    return this.notifications.filter(n =>
      n.title?.toLowerCase().includes(q) ||
      n.body?.toLowerCase().includes(q) ||
      n.eventType?.toLowerCase().includes(q)
    );
  }

  // ── Data ──────────────────────────────────────────────────────────────────

  private buildFilter(): NotificationFilter {
    return {
      status: this.activeTab,
      page:   this.page,
      size:   this.size,
    };
  }

  load(): void {
    this.loading = true;
    this.svc.getNotifications(this.buildFilter()).subscribe({
      next: r => {
        this.notifications = r.notifications;
        this.total         = r.totalElements;
        if (this.activeTab === 'ALL') {
          this.totalAlertsCount = r.totalElements;
        }
        this.unreadCount = r.unreadCount;
        this.loading     = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); },
    });
  }

  loadMore(): void {
    this.page++;
    this.svc.getNotifications(this.buildFilter()).subscribe({
      next: r => {
        this.notifications = [...this.notifications, ...r.notifications];
        this.cdr.markForCheck();
      },
    });
  }

  // ── Actions ───────────────────────────────────────────────────────────────

  toggleExpand(n: Notification): void {
    this.expandedId = this.expandedId === n.id ? null : n.id;
    if (n.status === 'UNREAD') this.doMarkRead(n);
    this.cdr.markForCheck();
  }

  doMarkRead(n: Notification): void {
    this.svc.markRead(n.id).subscribe({
      next: updated => {
        this.notifications = this.notifications.map(x => x.id === n.id ? updated : x);
        this.unreadCount   = Math.max(0, this.unreadCount - 1);
        this.cdr.markForCheck();
      },
    });
  }

  markAllRead(): void {
    this.svc.markAllRead().subscribe({
      next: () => {
        this.notifications = this.notifications.map(n => ({ ...n, status: 'READ' as NotificationStatus }));
        this.unreadCount   = 0;
        this.snackBar.open('All marked as read', undefined, { duration: 2500 });
        this.cdr.markForCheck();
      },
      error: () => this.snackBar.open('Failed', 'Dismiss', { duration: 4000 }),
    });
  }

  archive(n: Notification, e: Event): void {
    e.stopPropagation();
    this.svc.archive(n.id).subscribe({
      next: () => {
        this.notifications = this.notifications.filter(x => x.id !== n.id);
        this.total--;
        this.snackBar.open('Archived', undefined, { duration: 2500 });
        this.cdr.markForCheck();
      },
      error: () => this.snackBar.open('Failed', 'Dismiss', { duration: 4000 }),
    });
  }

  unarchive(n: Notification, e: Event): void {
    e.stopPropagation();
    this.svc.unarchive(n.id).subscribe({
      next: () => {
        this.notifications = this.notifications.filter(x => x.id !== n.id);
        this.total--;
        this.snackBar.open('Unarchived', undefined, { duration: 2500 });
        this.cdr.markForCheck();
      },
      error: () => this.snackBar.open('Failed', 'Dismiss', { duration: 4000 }),
    });
  }

  archiveAll(): void {
    this.svc.archiveAll().subscribe({
      next: () => {
        this.notifications = [];
        this.total         = 0;
        this.unreadCount   = 0;
        this.snackBar.open('All archived', undefined, { duration: 2500 });
        this.cdr.markForCheck();
      },
      error: () => this.snackBar.open('Failed', 'Dismiss', { duration: 4000 }),
    });
  }

  delete(n: Notification, e: Event): void {
    e.stopPropagation();
    this.svc.delete(n.id).subscribe({
      next: () => {
        this.notifications = this.notifications.filter(x => x.id !== n.id);
        this.total--;
        if (n.status === 'UNREAD') this.unreadCount = Math.max(0, this.unreadCount - 1);
        this.cdr.markForCheck();
      },
      error: () => this.snackBar.open('Failed', 'Dismiss', { duration: 4000 }),
    });
  }

  // ── Display ───────────────────────────────────────────────────────────────

  senderInitial(n: Notification): string {
    if (!n.sender || n.sender.isSystem) return '⚙';
    return n.sender.name?.charAt(0)?.toUpperCase() ?? '?';
  }

  formatTime(iso: string): string {
    if (!iso) return '';
    const d   = new Date(iso);
    const now = new Date();
    const ms  = now.getTime() - d.getTime();
    if (ms < 60_000)     return 'just now';
    if (ms < 3_600_000)  return `${Math.floor(ms / 60_000)}m ago`;
    if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h ago`;
    if (ms < 604_800_000)return `${Math.floor(ms / 86_400_000)}d ago`;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  get hasMore(): boolean { return (this.page + 1) * this.size < this.total; }
  trackById(_: number, n: Notification): string { return n.id; }
}

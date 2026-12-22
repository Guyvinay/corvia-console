import {
  Component,
  OnInit,
  OnDestroy,
  Input,
  ElementRef,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { Router } from "@angular/router";
import { Subject, takeUntil } from "rxjs";
import { MatIconModule } from "@angular/material/icon";
import { MatButtonModule } from "@angular/material/button";
import { MatTooltipModule } from "@angular/material/tooltip";
import { AppNotification } from "../../core/models/notification.model";
import { NotificationService } from "../../core/services/notification.service";

@Component({
  selector: "app-notification-bell",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, MatIconModule, MatButtonModule, MatTooltipModule],
  templateUrl: "./notification-bell.component.html",
  styleUrls: ["./notification-bell.component.scss"],
})
export class NotificationBellComponent implements OnInit, OnDestroy {
  @Input() isCollapsed = false;

  notifications: AppNotification[] = [];
  unreadCount = 0;
  open = false;
  popoverTop = 0;
  popoverLeft = 0;

  private destroy$ = new Subject<void>();
  private hoverTimeout: any;

  constructor(
    private notificationService: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private el: ElementRef,
  ) {}

  ngOnInit(): void {
    this.notificationService.notifications$
      .pipe(takeUntil(this.destroy$))
      .subscribe((n) => {
        this.notifications = n;
        this.cdr.markForCheck();
      });

    this.notificationService.unreadCount$
      .pipe(takeUntil(this.destroy$))
      .subscribe((n) => {
        this.unreadCount = n;
        this.cdr.markForCheck();
      });
  }

  ngOnDestroy(): void {
    clearTimeout(this.hoverTimeout);
    this.destroy$.next();
    this.destroy$.complete();
  }

  onMouseEnter(event: MouseEvent): void {
    clearTimeout(this.hoverTimeout);
    const target = (event.currentTarget as HTMLElement) || this.el.nativeElement;
    this.hoverTimeout = setTimeout(() => {
      this.updatePosition(target);
      this.open = true;
      this.cdr.markForCheck();
    }, 150);
  }

  onMouseLeave(): void {
    clearTimeout(this.hoverTimeout);
    this.hoverTimeout = setTimeout(() => {
      this.open = false;
      this.cdr.markForCheck();
    }, 300);
  }

  updatePosition(target: HTMLElement): void {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    this.popoverLeft = rect.right + 10;
    const panelHeight = 420;
    this.popoverTop = Math.max(16, Math.min(rect.top - 100, window.innerHeight - panelHeight - 20));
  }

  onBellClick(event?: MouseEvent): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
      const target = (event.currentTarget as HTMLElement) || this.el.nativeElement;
      this.updatePosition(target);
    }
    this.open = !this.open;
    this.cdr.markForCheck();
  }

  goToNotificationsPage(event?: MouseEvent): void {
    if (event) event.stopPropagation();
    this.open = false;
    this.router.navigate(["/notifications"]);
  }

  toggle(): void {
    this.open = !this.open;
  }

  close(): void {
    this.open = false;
  }

  markAllRead(event?: MouseEvent): void {
    if (event) event.stopPropagation();
    this.notificationService.markAllRead();
  }

  onItemClick(n: AppNotification, event?: MouseEvent): void {
    if (event) event.stopPropagation();
    this.notificationService.markRead(n.notificationId);
    if (n.actionUrl) {
      this.router.navigateByUrl(n.actionUrl);
    } else {
      this.router.navigate(["/notifications"]);
    }
    this.close();
  }

  trackById(_: number, n: AppNotification): string {
    return n.notificationId;
  }

  iconName(type: string): string {
    return (
      {
        NEW_MESSAGE: "chat_bubble",
        MENTION: "alternate_email",
        SYSTEM: "info",
      }[type] ?? "notifications"
    );
  }

  iconClass(type: string): string {
    return (
      {
        NEW_MESSAGE: "notif-item__icon--message",
        MENTION: "notif-item__icon--mention",
        SYSTEM: "notif-item__icon--system",
      }[type] ?? "notif-item__icon--system"
    );
  }

  formatTime(iso: string): string {
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    if (diffMs < 60_000) return "just now";
    if (diffMs < 3_600_000) return `${Math.floor(diffMs / 60_000)}m ago`;
    if (diffMs < 86_400_000) return `${Math.floor(diffMs / 3_600_000)}h ago`;
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  }
}

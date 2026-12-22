import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { AuthService } from '../../core/services/auth.service';
import { Subject, takeUntil } from 'rxjs';
import { ChatService } from '../../core/services/chat.service';
import { NotificationService } from '../../core/services/notification.service';
import { AppNotification } from '../../core/models/notification.model';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatIconModule,
    MatTooltipModule,
    MatMenuModule,
    MatButtonModule,
    MatDividerModule,
  ],
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.scss'],
})
export class SidebarComponent implements OnInit, OnDestroy {
  readonly DEFAULT_WIDTH = 220;
  readonly MIN_WIDTH = 180;
  readonly MAX_WIDTH = 360;
  readonly COLLAPSED_WIDTH = 64;
  readonly SNAP_THRESHOLD = 130;

  isCollapsed = false;
  sidebarWidth = 220;
  isDragging = false;

  private startX = 0;
  private startWidth = 220;

  allNavItems = [
    {
      label: 'Home',
      icon: 'home',
      route: '/home',
      exact: true,
      tooltip: 'Dashboard',
      enabled: true,
    },
    {
      label: 'AI',
      icon: 'smart_toy',
      route: '/ai',
      exact: false,
      tooltip: 'AI agents & knowledge base',
      enabled: true,
    },
    {
      label: 'Links',
      icon: 'link',
      route: '/links',
      tooltip: 'URL Shortener',
      enabled: true,
    },
    {
      label: 'Email',
      icon: 'alternate_email',
      route: '/email',
      tooltip: 'Email campaigns',
      enabled: true,
    },
  ];

  allMoreNavItems = [

  ];

  navItems: any[] = [];
  moreNavItems: any[] = [];

  bottomItems = [
    { label: 'Settings', icon: 'settings', route: '/settings' },
  ];

  totalUnread = 0;
  notifications: AppNotification[] = [];
  notifUnreadCount = 0;
  private destroy$ = new Subject<void>();

  constructor(
    public authService: AuthService,
    public chatService: ChatService,
    public notificationService: NotificationService,
    private router: Router
  ) {}

  ngOnInit(): void {
    // Restore sidebar state from localStorage
    const savedCollapsed = localStorage.getItem('corvia_sidebar_collapsed');
    if (savedCollapsed !== null) {
      this.isCollapsed = savedCollapsed === 'true';
    }

    const savedWidth = localStorage.getItem('corvia_sidebar_width');
    if (savedWidth !== null) {
      const parsed = parseInt(savedWidth, 10);
      if (!isNaN(parsed) && parsed >= this.MIN_WIDTH && parsed <= this.MAX_WIDTH) {
        this.sidebarWidth = parsed;
      }
    }

    this.applyWidthToCss();
    this.navItems = [...this.allNavItems];

    // Connect WebSocket when shell loads
    this.chatService.connect();

    this.chatService.totalUnread$
      .pipe(takeUntil(this.destroy$))
      .subscribe(n => { this.totalUnread = n; });

    this.notificationService.notifications$
      .pipe(takeUntil(this.destroy$))
      .subscribe(n => { this.notifications = n; });

    this.notificationService.unreadCount$
      .pipe(takeUntil(this.destroy$))
      .subscribe(n => { this.notifUnreadCount = n; });
  }

  onNotifClick(n: AppNotification): void {
    this.notificationService.markRead(n.notificationId);
    if (n.actionUrl) {
      this.router.navigateByUrl(n.actionUrl);
    } else {
      this.router.navigate(['/notifications']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  toggleCollapse(): void {
    this.isCollapsed = !this.isCollapsed;
    localStorage.setItem('corvia_sidebar_collapsed', String(this.isCollapsed));
    this.applyWidthToCss();
  }

  isMoreActive(): boolean {
    const currentUrl = this.router.url;
    return this.moreNavItems.some(item => currentUrl.startsWith(item.route));
  }

  onResizeStart(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = true;
    this.startX = event.clientX;
    this.startWidth = this.isCollapsed ? this.COLLAPSED_WIDTH : this.sidebarWidth;

    const mouseMoveHandler = (e: MouseEvent) => this.onResize(e);
    const mouseUpHandler = () => {
      this.onResizeEnd();
      window.removeEventListener('mousemove', mouseMoveHandler);
      window.removeEventListener('mouseup', mouseUpHandler);
    };

    window.addEventListener('mousemove', mouseMoveHandler);
    window.addEventListener('mouseup', mouseUpHandler);
  }

  onResize(event: MouseEvent): void {
    if (!this.isDragging) return;
    const deltaX = event.clientX - this.startX;
    let newWidth = this.startWidth + deltaX;

    if (newWidth < this.SNAP_THRESHOLD) {
      if (!this.isCollapsed) {
        this.isCollapsed = true;
        localStorage.setItem('corvia_sidebar_collapsed', 'true');
      }
    } else {
      if (this.isCollapsed) {
        this.isCollapsed = false;
        localStorage.setItem('corvia_sidebar_collapsed', 'false');
      }
      if (newWidth < this.MIN_WIDTH) newWidth = this.MIN_WIDTH;
      if (newWidth > this.MAX_WIDTH) newWidth = this.MAX_WIDTH;
      this.sidebarWidth = newWidth;
      localStorage.setItem('corvia_sidebar_width', String(this.sidebarWidth));
    }
    this.applyWidthToCss();
  }

  onResizeEnd(): void {
    this.isDragging = false;
  }

  resetWidth(event: MouseEvent): void {
    event.preventDefault();
    this.isCollapsed = false;
    this.sidebarWidth = this.DEFAULT_WIDTH;
    localStorage.setItem('corvia_sidebar_collapsed', 'false');
    localStorage.setItem('corvia_sidebar_width', String(this.sidebarWidth));
    this.applyWidthToCss();
  }

  private applyWidthToCss(): void {
    const widthVal = this.isCollapsed ? `${this.COLLAPSED_WIDTH}px` : `${this.sidebarWidth}px`;
    document.documentElement.style.setProperty('--sidebar-width', widthVal);
  }

  logout(): void {
    this.chatService.disconnect();
    this.authService.logout();
  }
}


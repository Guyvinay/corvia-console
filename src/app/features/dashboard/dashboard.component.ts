import {
  Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

import { DashboardService } from './services/dashboard.service';
import { AuthService } from '../../core/services/auth.service';
import {
  DashboardSummary, QuickAction,
  RecentMessage, RecentNotification,
} from './dashboard.models';
import { ReplacePipe } from '../../core/pipes/replace.pipe';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterModule,
    MatIconModule, MatProgressSpinnerModule, MatTooltipModule,
    DatePipe,
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent implements OnInit {
  summary:       DashboardSummary | null = null;
  loading        = true;
  currentHour    = new Date().getHours();
  readonly today = new Date();

  // Messages + Notifications
  messages:       RecentMessage[]      = [];
  notifications:  RecentNotification[] = [];
  unreadMessages  = 0;
  unreadNotifs    = 0;

  readonly quickActions: QuickAction[] = [
    {
      label: 'AI Assistant',
      desc:  'Chat with agents & query knowledge',
      icon:  'smart_toy',
      color: '#4338ca',
      route: '/ai',
    },
    {
      label: 'MCP Servers',
      desc:  'Connect enterprise tools & APIs',
      icon:  'hub',
      color: '#7c3aed',
      route: '/settings/mcp-servers',
    },
    {
      label: 'New campaign',
      desc:  'Send an email campaign',
      icon:  'send',
      color: '#dc2626',
      route: '/email',
    },
    {
      label: 'Shorten link',
      desc:  'Create a short URL',
      icon:  'link',
      color: '#d97706',
      route: '/links',
    },
    {
      label: 'Messages',
      desc:  'Open team chat inbox',
      icon:  'chat_bubble_outline',
      color: '#059669',
      route: '/messages',
    },
    {
      label: 'Invite member',
      desc:  'Add someone to your workspace',
      icon:  'person_add',
      color: '#0891b2',
      route: '/settings/members',
    },
  ];

  constructor(
    private svc: DashboardService,
    public auth: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    // Main summary fan-out
    this.svc.getSummaryFanOut().subscribe({
      next: s => {
        this.summary = s as DashboardSummary;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
      },
    });

    // Recent messages
    const email = this.auth.currentUser?.email;
    if (email) {
      this.svc.getRecentMessages(email).subscribe({
        next: msgs => {
          this.messages       = msgs;
          this.unreadMessages = msgs.filter(m => !m.isRead).length;
          this.cdr.markForCheck();
        },
      });
    }

    // Recent notifications
    this.svc.getRecentNotifications().subscribe({
      next: notifs => {
        this.notifications = notifs;
        this.unreadNotifs   = notifs.filter(n => n.status === 'UNREAD').length;
        this.cdr.markForCheck();
      },
    });
  }

  // ── Computed ──────────────────────────────────────────────────────────────

  get greeting(): string {
    const h = this.currentHour;
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  get firstName(): string {
    return this.auth.currentUser?.name?.split(' ')[0] ?? '';
  }

  get tenantName(): string {
    return this.auth.currentUser?.tenant.tenantName ?? '';
  }

  // ── Formatters ────────────────────────────────────────────────────────────

  formatNumber(n: number): string {
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
    if (n >= 1_000)     return (n / 1_000).toFixed(1) + 'K';
    return String(n);
  }

  formatTime(iso: string): string {
    const d   = new Date(iso);
    const now = new Date();
    const ms  = now.getTime() - d.getTime();
    if (ms < 60_000)     return 'just now';
    if (ms < 3_600_000)  return `${Math.floor(ms / 60_000)}m ago`;
    if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h ago`;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  // ── Display helpers ───────────────────────────────────────────────────────

  actorInitial(name: string): string {
    return name?.charAt(0)?.toUpperCase() ?? '?';
  }

  roleClass(role: string): string {
    return ({
      ADMIN:  'role--admin',
      MEMBER: 'role--member',
      VIEWER: 'role--viewer',
    } as Record<string, string>)[role] ?? 'role--member';
  }

  notifEventIcon(eventType: string): string {
    return ({
      AUTH_LOGIN:           'login',
      AUTH_MFA_FAILED:      'security',
      MEMBER_INVITED:       'person_add',
      MEMBER_JOINED:        'how_to_reg',
      MEMBER_REMOVED:       'person_remove',
      ROLE_CHANGED:         'admin_panel_settings',
      CONTENT_PUBLISHED:    'public',
      CONTENT_COMMENT:      'comment',
      WORKSPACE_UPDATED:    'domain',
      SECURITY_ALERT:       'gpp_bad',
      SYSTEM_ANNOUNCEMENT:  'campaign',
      MENTION:              'alternate_email',
      NEW_MESSAGE:          'chat_bubble',
    } as Record<string, string>)[eventType] ?? 'notifications';
  }

  notifEventColor(eventType: string): string {
    return ({
      AUTH_MFA_FAILED:     '#dc2626',
      SECURITY_ALERT:      '#dc2626',
      MEMBER_INVITED:      '#0891b2',
      MEMBER_JOINED:       '#059669',
      MEMBER_REMOVED:      '#dc2626',
      CONTENT_PUBLISHED:   '#059669',
      CONTENT_COMMENT:     '#7c3aed',
      ROLE_CHANGED:        '#d97706',
      MENTION:             '#d97706',
      NEW_MESSAGE:         '#4338ca',
      SYSTEM_ANNOUNCEMENT: '#0284c7',
    } as Record<string, string>)[eventType] ?? '#7c3aed';
  }
}
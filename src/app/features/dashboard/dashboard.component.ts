import {
  Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, forkJoin, of } from 'rxjs';

import { DashboardService } from './services/dashboard.service';
import { AuthService } from '../../core/services/auth.service';
import {
  AiDashboardSummary,
  DashboardRange,
  DashboardRole,
  DashboardSummary,
  QuickAction,
  RecentMessage,
  RecentNotification,
  TenantLeaderboardItem,
  UserWorkspaceResponse,
} from './dashboard.models';
import { UsageTrendChartComponent } from './widgets/usage-trend-chart.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatIconModule,
    MatTooltipModule,
    DatePipe,
    UsageTrendChartComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent implements OnInit {
  role: DashboardRole = 'USER';
  range: DashboardRange = '7d';
  scopeTenant = 'ALL'; // SUPER_ADMIN: 'ALL' | 'public' | <tenantSchema>
  readonly ranges: DashboardRange[] = ['24h', '7d', '30d', '90d'];

  loading = true;
  refreshing = false;
  errorMessage: string | null = null;
  currentHour = new Date().getHours();
  readonly today = new Date();

  // Role-specific datasets
  aiSummary: AiDashboardSummary | null = null;
  tenantLeaderboard: TenantLeaderboardItem[] = [];
  userWorkspace: UserWorkspaceResponse | null = null;

  // Secondary workspace datasets
  channelsSummary: DashboardSummary | null = null;
  messages: RecentMessage[] = [];
  notifications: RecentNotification[] = [];
  unreadMessages = 0;
  unreadNotifs = 0;

  // User inline quick-ask prompt
  quickPrompt = '';

  constructor(
    private svc: DashboardService,
    public auth: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    // Optimistically pre-select role, then confirm against verified backend role
    this.role = this.auth.effectiveDashboardRole;

    this.svc.getDashboardRole()
      .pipe(catchError(() => of({ role: this.auth.effectiveDashboardRole })))
      .subscribe(res => {
        this.role = res.role;
        if (this.role === 'TENANT_ADMIN') {
          this.scopeTenant = this.auth.currentUser?.tenant?.tenantId || 'public';
        } else if (this.role === 'SUPER_ADMIN') {
          this.scopeTenant = 'ALL';
        }
        this.loadDashboardData();
      });

    this.loadAmbientFeeds();
  }

  // ── Data Loading ──────────────────────────────────────────────────────────

  loadDashboardData(isRefresh = false): void {
    if (isRefresh) {
      this.refreshing = true;
    } else {
      this.loading = true;
    }
    this.errorMessage = null;
    this.cdr.markForCheck();

    if (this.role === 'USER') {
      this.svc.getUserWorkspace().subscribe({
        next: ws => {
          this.userWorkspace = ws;
          this.loading = false;
          this.refreshing = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Could not load your AI workspace right now.';
          this.loading = false;
          this.refreshing = false;
          this.cdr.markForCheck();
        },
      });
      return;
    }

    const reqTenant = this.role === 'SUPER_ADMIN' ? this.scopeTenant : undefined;
    const requests: any = {
      summary: this.svc.getAiSummary(this.range, reqTenant),
    };
    if (this.role === 'SUPER_ADMIN') {
      requests.tenants = this.svc.getTenantLeaderboard(this.range).pipe(catchError(() => of([])));
    }

    forkJoin(requests).subscribe({
      next: (res: any) => {
        this.aiSummary = res.summary;
        if (res.tenants) {
          this.tenantLeaderboard = res.tenants;
        }
        this.loading = false;
        this.refreshing = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.errorMessage = 'Could not load AI analytics. Check that dev-ai-server is running.';
        this.loading = false;
        this.refreshing = false;
        this.cdr.markForCheck();
      },
    });
  }

  private loadAmbientFeeds(): void {
    // Secondary channels (Email / Links) loaded quietly without blocking AI command center
    this.svc.getChannelsSummary().subscribe({
      next: s => {
        this.channelsSummary = s;
        this.cdr.markForCheck();
      },
    });

    const email = this.auth.currentUser?.email;
    if (email) {
      this.svc.getRecentMessages(email).subscribe({
        next: msgs => {
          this.messages = msgs;
          this.unreadMessages = msgs.filter(m => !m.isRead).length;
          this.cdr.markForCheck();
        },
      });
    }

    this.svc.getRecentNotifications(8).subscribe({
      next: notifs => {
        this.notifications = notifs;
        this.unreadNotifs = notifs.filter(n => n.status === 'UNREAD').length;
        this.cdr.markForCheck();
      },
    });
  }

  // ── User Interactions ─────────────────────────────────────────────────────

  setRange(r: DashboardRange): void {
    if (this.range === r) return;
    this.range = r;
    this.loadDashboardData(true);
  }

  onTenantScopeChange(schema: string): void {
    this.scopeTenant = schema;
    this.loadDashboardData(true);
  }

  drillIntoTenant(schema: string): void {
    if (this.role !== 'SUPER_ADMIN') return;
    this.scopeTenant = schema;
    this.loadDashboardData(true);
  }

  resetToAllTenants(): void {
    if (this.role !== 'SUPER_ADMIN') return;
    this.scopeTenant = 'ALL';
    this.loadDashboardData(true);
  }

  refresh(): void {
    this.loadDashboardData(true);
    this.loadAmbientFeeds();
  }

  launchQuickPrompt(): void {
    const q = this.quickPrompt.trim();
    if (!q) {
      this.router.navigate(['/ai']);
      return;
    }
    this.router.navigate(['/ai'], { queryParams: { prompt: q } });
  }

  // ── Computed Labels ───────────────────────────────────────────────────────

  get greeting(): string {
    if (this.currentHour < 12) return 'Good morning';
    if (this.currentHour < 17) return 'Good afternoon';
    return 'Good evening';
  }

  get firstName(): string {
    return this.auth.currentUser?.name?.split(' ')[0] ?? 'there';
  }

  get heroTitle(): string {
    if (this.role === 'SUPER_ADMIN') {
      if (this.scopeTenant === 'ALL') return 'Platform Control Tower';
      const match = this.aiSummary?.availableTenants?.find(t => t.tenantSchema === this.scopeTenant);
      return match?.displayName || this.scopeTenant;
    }
    return this.auth.currentUser?.tenant?.tenantName || 'Workspace';
  }

  get heroBadge(): string {
    if (this.role === 'SUPER_ADMIN') {
      return this.scopeTenant === 'ALL' ? 'Super Admin · All Tenants' : `Viewing: ${this.scopeTenant}`;
    }
    if (this.role === 'TENANT_ADMIN') {
      const plan = this.auth.currentUser?.tenant?.plan;
      return plan ? `Tenant Admin · ${plan}` : 'Tenant Admin';
    }
    return 'Personal Workspace';
  }

  get quickActions(): QuickAction[] {
    if (this.role === 'SUPER_ADMIN') {
      return [
        { label: 'AI Assistant', desc: 'Test agents & RAG live', icon: 'smart_toy', color: '#4338ca', route: '/ai' },
        { label: 'AI Agents', desc: 'Configure embeds & keys', icon: 'psychology', color: '#7c3aed', route: '/settings/ai/agents' },
        { label: 'Tenants', desc: 'Monitor customer orgs', icon: 'apartment', color: '#0284c7', route: '/settings/tenants' },
        { label: 'Tools & APIs', desc: 'MCP servers & OpenAPI', icon: 'hub', color: '#059669', route: '/settings/ai/tools/mcp' },
        { label: 'Knowledge Library', desc: 'RAG docs & collections', icon: 'menu_book', color: '#d97706', route: '/settings/ai/knowledge' },
        { label: 'Members', desc: 'Manage workspace access', icon: 'group', color: '#0891b2', route: '/settings/members' },
      ];
    }
    if (this.role === 'TENANT_ADMIN') {
      return [
        { label: 'AI Assistant', desc: 'Chat with your agents', icon: 'smart_toy', color: '#4338ca', route: '/ai' },
        { label: 'AI Agents', desc: 'Build & embed agents', icon: 'psychology', color: '#7c3aed', route: '/settings/ai/agents' },
        { label: 'Upload Knowledge', desc: 'Index docs for RAG', icon: 'upload_file', color: '#d97706', route: '/settings/ai/knowledge' },
        { label: 'Tools & APIs', desc: 'MCP & REST integrations', icon: 'hub', color: '#059669', route: '/settings/ai/tools/mcp' },
        { label: 'Invite Member', desc: 'Grow your team', icon: 'person_add', color: '#0891b2', route: '/settings/members' },
        { label: 'Email Campaign', desc: 'Reach your audience', icon: 'send', color: '#dc2626', route: '/email' },
      ];
    }
    return [];
  }

  get loginNotifications(): RecentNotification[] {
    return this.notifications
      .filter(n => ['AUTH_LOGIN', 'AUTH_MFA_FAILED', 'SECURITY_ALERT', 'ROLE_CHANGED'].includes(n.eventType))
      .slice(0, 4);
  }

  get maxActivityCount(): number {
    const counts = this.userWorkspace?.activitySeries?.map(p => p.count) ?? [];
    return Math.max(...counts, 1);
  }

  get filteredTenantsForTable(): TenantLeaderboardItem[] {
    return this.tenantLeaderboard ?? [];
  }

  // ── Formatters ────────────────────────────────────────────────────────────

  formatNumber(n: number | null | undefined): string {
    const val = n ?? 0;
    if (val >= 1_000_000) return (val / 1_000_000).toFixed(1) + 'M';
    if (val >= 1_000) return (val / 1_000).toFixed(1) + 'K';
    return String(val);
  }

  formatLatency(ms: number | null | undefined): string {
    const val = ms ?? 0;
    if (val <= 0) return '—';
    if (val >= 1000) return (val / 1000).toFixed(1) + 's';
    return `${val}ms`;
  }

  formatDelta(pct: number | null | undefined): string {
    const val = pct ?? 0;
    if (val === 0) return '0%';
    return `${val > 0 ? '+' : ''}${val}%`;
  }

  formatTime(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    const ms = Date.now() - d.getTime();
    if (ms < 60_000) return 'just now';
    if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
    if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h ago`;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  sourceColor(key: string): string {
    return ({
      WIDGET: '#4338ca',
      EMBED: '#7c3aed',
      API: '#0284c7',
      CONSOLE: '#059669',
      ASSISTANT: '#0d9488',
      KNOWLEDGE: '#d97706',
      GENERAL_CHAT: '#64748b',
    } as Record<string, string>)[(key || '').toUpperCase()] ?? '#6366f1';
  }

  providerColor(provider: string): string {
    return ({
      gemini: '#4285f4',
      openai: '#10a37f',
      anthropic: '#d97706',
      ollama: '#6366f1',
    } as Record<string, string>)[(provider || '').toLowerCase()] ?? '#64748b';
  }

  errorChipClass(rate: number): string {
    if (rate >= 5) return 'db-stat__chip--red';
    if (rate >= 1) return 'db-stat__chip--amber';
    return 'db-stat__chip--green';
  }

  notifEventIcon(eventType: string): string {
    return ({
      AUTH_LOGIN: 'login',
      AUTH_MFA_FAILED: 'security',
      MEMBER_INVITED: 'person_add',
      MEMBER_JOINED: 'how_to_reg',
      MEMBER_REMOVED: 'person_remove',
      ROLE_CHANGED: 'admin_panel_settings',
      CONTENT_PUBLISHED: 'public',
      CONTENT_COMMENT: 'comment',
      WORKSPACE_UPDATED: 'domain',
      SECURITY_ALERT: 'gpp_bad',
      SYSTEM_ANNOUNCEMENT: 'campaign',
      MENTION: 'alternate_email',
      NEW_MESSAGE: 'chat_bubble',
    } as Record<string, string>)[eventType] ?? 'notifications';
  }

  notifEventColor(eventType: string): string {
    return ({
      AUTH_MFA_FAILED: '#dc2626',
      SECURITY_ALERT: '#dc2626',
      MEMBER_INVITED: '#0891b2',
      MEMBER_JOINED: '#059669',
      MEMBER_REMOVED: '#dc2626',
      CONTENT_PUBLISHED: '#059669',
      CONTENT_COMMENT: '#7c3aed',
      ROLE_CHANGED: '#d97706',
      MENTION: '#d97706',
      NEW_MESSAGE: '#4338ca',
      SYSTEM_ANNOUNCEMENT: '#0284c7',
    } as Record<string, string>)[eventType] ?? '#7c3aed';
  }
}

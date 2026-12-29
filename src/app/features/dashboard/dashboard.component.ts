import {
  Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, of } from 'rxjs';

import { DashboardService } from './services/dashboard.service';
import { AuthService } from '../../core/services/auth.service';
import {
  AgentPerformanceItem,
  AiKpiSummary,
  BreakdownItem,
  DashboardConfigResponse,
  DashboardRange,
  DashboardRole,
  DashboardSummary,
  ModelUsageItem,
  MyStatsWidgetData,
  PagedTenantLeaderboard,
  QuickAction,
  RagHealthSummary,
  RecentErrorItem,
  RecentMessage,
  RecentNotification,
  TenantOption,
  TimeSeriesPoint,
  ToolHealthSummary,
  UserWorkspaceResponse,
  WidgetConfigSource,
  WidgetItemDto,
  WidgetPrefInput,
  WidgetState,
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

  configLoading = true;
  configError: string | null = null;
  configSource: WidgetConfigSource = 'DEFAULT';
  widgets: WidgetItemDto[] = [];
  availableTenants: TenantOption[] = [];

  // Per-widget independent state (never blocks other widgets!)
  states: Record<string, WidgetState> = {};

  // Tenant leaderboard pagination
  tenantPage = 0;
  readonly tenantPageSize = 10;

  // Customize slide-over drawer
  drawerOpen = false;
  drawerTab: 'me' | 'role' = 'me';
  draftMyWidgets: WidgetItemDto[] = [];
  savingMyConfig = false;

  // Admin role widget config state
  roleCodeToEdit = 'USER';
  roleCodeInput = 'USER';
  draftRoleWidgets: WidgetItemDto[] = [];
  roleConfigSource: WidgetConfigSource = 'DEFAULT';
  loadingRoleConfig = false;
  savingRoleConfig = false;
  configToast: string | null = null;

  // User inline quick-ask prompt
  quickPrompt = '';
  currentHour = new Date().getHours();
  readonly today = new Date();

  constructor(
    private svc: DashboardService,
    public auth: AuthService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.role = this.auth.effectiveDashboardRole;
    const qpTenant = this.route.snapshot.queryParamMap.get('tenant');
    if (this.auth.isSuperAdmin && qpTenant) {
      this.scopeTenant = qpTenant;
    }
    this.loadConfigAndWidgets();
  }

  // ── Layout Resolution (User DB -> Role DB -> Default) ────────────────────

  loadConfigAndWidgets(): void {
    this.configLoading = true;
    this.configError = null;
    this.cdr.markForCheck();

    this.svc.getConfig().subscribe({
      next: cfg => this.applyConfig(cfg),
      error: () => {
        this.configLoading = false;
        this.configError = 'Could not load dashboard configuration.';
        this.cdr.markForCheck();
      },
    });
  }

  private applyConfig(cfg: DashboardConfigResponse): void {
    this.role = (cfg.role as DashboardRole) || this.auth.effectiveDashboardRole;
    this.configSource = cfg.source;
    this.widgets = [...(cfg.widgets ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
    this.configLoading = false;

    if (this.role === 'TENANT_ADMIN') {
      this.scopeTenant = cfg.tenantSchema || this.auth.currentUser?.tenant?.tenantId || 'public';
    } else if (this.role === 'SUPER_ADMIN' && !this.scopeTenant) {
      this.scopeTenant = 'ALL';
    }

    if (this.role === 'SUPER_ADMIN' && this.availableTenants.length === 0) {
      this.svc.getTenantOptions().pipe(catchError(() => of([]))).subscribe(list => {
        this.availableTenants = list;
        this.cdr.markForCheck();
      });
    }

    this.fetchAllEnabledWidgets(false);
    this.cdr.markForCheck();
  }

  get enabledWidgets(): WidgetItemDto[] {
    return this.widgets.filter(w => w.enabled);
  }

  get isAdmin(): boolean {
    return this.role === 'SUPER_ADMIN' || this.role === 'TENANT_ADMIN';
  }

  // ── Independent Per-Widget Fetching ──────────────────────────────────────

  fetchAllEnabledWidgets(rangeSensitiveOnly = false): void {
    for (const w of this.enabledWidgets) {
      if (rangeSensitiveOnly && !w.rangeSensitive) continue;
      this.fetchWidget(w.widgetKey);
    }
  }

  fetchWidget(key: string): void {
    const existing = this.states[key];
    this.states[key] = { loading: true, error: null, data: existing?.data ?? null };
    this.cdr.markForCheck();

    const tenant = this.role === 'SUPER_ADMIN' ? this.scopeTenant : undefined;
    const handle = <T>(obs$: import('rxjs').Observable<T>) => {
      obs$.subscribe({
        next: data => {
          this.states[key] = { loading: false, error: null, data };
          this.cdr.markForCheck();
        },
        error: () => {
          this.states[key] = {
            loading: false,
            error: 'Failed to load widget data',
            data: existing?.data ?? null,
          };
          this.cdr.markForCheck();
        },
      });
    };

    switch (key) {
      case 'KPI_STRIP':
        handle(this.svc.getKpisWidget(this.range, tenant));
        break;
      case 'USAGE_TREND':
        handle(this.svc.getTrendWidget(this.range, tenant));
        break;
      case 'TENANT_LEADERBOARD':
        handle(this.svc.getTenantsWidget(this.range, this.tenantPage, this.tenantPageSize));
        break;
      case 'AGENT_PERFORMANCE':
        handle(this.svc.getAgentsWidget(this.range, tenant, 8));
        break;
      case 'MODEL_BREAKDOWN':
        handle(this.svc.getModelsWidget(this.range, tenant, 6));
        break;
      case 'SOURCE_MIX':
        handle(this.svc.getSourcesWidget(this.range, tenant));
        break;
      case 'TOOL_HEALTH':
        handle(this.svc.getToolHealthWidget(this.range, tenant));
        break;
      case 'RAG_HEALTH':
        handle(this.svc.getRagHealthWidget(tenant));
        break;
      case 'RECENT_ERRORS':
        handle(this.svc.getRecentErrorsWidget(this.range, tenant, 8));
        break;
      case 'USER_STATS':
        handle(this.svc.getMyStatsWidget(this.range));
        break;
      case 'USER_AGENTS':
        handle(this.svc.getMyAgentsWidget(6));
        break;
      case 'USER_RECENT_CHATS':
        handle(this.svc.getMyConversationsWidget(5));
        break;
      case 'NOTIFICATIONS':
        handle(this.svc.getRecentNotifications(6));
        break;
      case 'MESSAGES': {
        const email = this.auth.currentUser?.email;
        handle(email ? this.svc.getRecentMessages(email) : of([]));
        break;
      }
      case 'CHANNELS_COMPACT':
        handle(this.svc.getChannelsSummary());
        break;
      case 'LOGIN_SECURITY':
        this.states[key] = { loading: false, error: null, data: { ready: true } };
        this.cdr.markForCheck();
        break;
      default:
        this.states[key] = { loading: false, error: null, data: null };
        this.cdr.markForCheck();
    }
  }

  stateOf<T = any>(key: string): WidgetState<T> {
    return (this.states[key] as WidgetState<T>) ?? { loading: false, error: null, data: null };
  }

  // Typed template accessors
  get kpis(): AiKpiSummary | null { return this.stateOf<AiKpiSummary>('KPI_STRIP').data; }
  get trend(): TimeSeriesPoint[] { return this.stateOf<TimeSeriesPoint[]>('USAGE_TREND').data ?? []; }
  get tenantPageData(): PagedTenantLeaderboard | null { return this.stateOf<PagedTenantLeaderboard>('TENANT_LEADERBOARD').data; }
  get topAgents(): AgentPerformanceItem[] { return this.stateOf<AgentPerformanceItem[]>('AGENT_PERFORMANCE').data ?? []; }
  get models(): ModelUsageItem[] { return this.stateOf<ModelUsageItem[]>('MODEL_BREAKDOWN').data ?? []; }
  get sources(): BreakdownItem[] { return this.stateOf<BreakdownItem[]>('SOURCE_MIX').data ?? []; }
  get toolHealth(): ToolHealthSummary | null { return this.stateOf<ToolHealthSummary>('TOOL_HEALTH').data; }
  get ragHealth(): RagHealthSummary | null { return this.stateOf<RagHealthSummary>('RAG_HEALTH').data; }
  get recentErrors(): RecentErrorItem[] { return this.stateOf<RecentErrorItem[]>('RECENT_ERRORS').data ?? []; }
  get myStats(): MyStatsWidgetData | null { return this.stateOf<MyStatsWidgetData>('USER_STATS').data; }
  get myAgents(): UserWorkspaceResponse['availableAgents'] { return this.stateOf<UserWorkspaceResponse['availableAgents']>('USER_AGENTS').data ?? []; }
  get myChats(): UserWorkspaceResponse['recentConversations'] { return this.stateOf<UserWorkspaceResponse['recentConversations']>('USER_RECENT_CHATS').data ?? []; }
  get notifications(): RecentNotification[] { return this.stateOf<RecentNotification[]>('NOTIFICATIONS').data ?? []; }
  get messages(): RecentMessage[] { return this.stateOf<RecentMessage[]>('MESSAGES').data ?? []; }
  get channels(): DashboardSummary | null { return this.stateOf<DashboardSummary>('CHANNELS_COMPACT').data; }

  get unreadNotifs(): number { return this.notifications.filter(n => n.status === 'UNREAD').length; }
  get unreadMessages(): number { return this.messages.filter(m => !m.isRead).length; }

  // ── Hero Controls ────────────────────────────────────────────────────────

  setRange(r: DashboardRange): void {
    if (this.range === r) return;
    this.range = r;
    this.tenantPage = 0;
    this.fetchAllEnabledWidgets(true);
  }

  onTenantScopeChange(schema: string): void {
    if (this.scopeTenant === schema) return;
    this.scopeTenant = schema;
    this.tenantPage = 0;
    for (const w of this.enabledWidgets) {
      if (['KPI_STRIP', 'USAGE_TREND', 'AGENT_PERFORMANCE', 'MODEL_BREAKDOWN', 'SOURCE_MIX', 'TOOL_HEALTH', 'RAG_HEALTH', 'RECENT_ERRORS'].includes(w.widgetKey)) {
        this.fetchWidget(w.widgetKey);
      }
    }
  }

  drillIntoTenant(schema: string): void {
    this.scopeTenant = schema;
    this.onTenantScopeChange(schema);
    this.fetchWidget('AGENT_PERFORMANCE');
  }

  resetToAllTenants(): void {
    this.scopeTenant = 'ALL';
    this.fetchAllEnabledWidgets(false);
  }

  changeTenantPage(delta: number): void {
    const total = this.tenantPageData?.totalElements ?? 0;
    const maxPage = Math.max(0, Math.ceil(total / this.tenantPageSize) - 1);
    const next = Math.min(maxPage, Math.max(0, this.tenantPage + delta));
    if (next === this.tenantPage) return;
    this.tenantPage = next;
    this.fetchWidget('TENANT_LEADERBOARD');
  }

  refresh(): void {
    this.fetchAllEnabledWidgets(false);
  }

  launchQuickPrompt(): void {
    const q = this.quickPrompt.trim();
    this.router.navigate(['/ai'], q ? { queryParams: { prompt: q } } : {});
  }

  // ── Customize Drawer (User Override & Admin Role Defaults) ───────────────

  openCustomizeDrawer(tab: 'me' | 'role' = 'me'): void {
    this.drawerTab = tab;
    this.draftMyWidgets = this.widgets.map(w => ({ ...w }));
    this.drawerOpen = true;
    this.configToast = null;
    if (tab === 'role' && this.isAdmin) {
      this.loadRoleConfig(this.roleCodeToEdit);
    }
    this.cdr.markForCheck();
  }

  closeCustomizeDrawer(): void {
    this.drawerOpen = false;
    this.cdr.markForCheck();
  }

  switchDrawerTab(tab: 'me' | 'role'): void {
    this.drawerTab = tab;
    if (tab === 'role' && this.isAdmin && this.draftRoleWidgets.length === 0) {
      this.loadRoleConfig(this.roleCodeToEdit);
    }
    this.cdr.markForCheck();
  }

  moveDraft(list: WidgetItemDto[], index: number, dir: -1 | 1): void {
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const tmp = list[index];
    list[index] = list[target];
    list[target] = tmp;
    this.cdr.markForCheck();
  }

  toggleSpan(w: WidgetItemDto): void {
    w.colSpan = w.colSpan === 2 ? 1 : 2;
    this.cdr.markForCheck();
  }

  saveMyLayout(): void {
    this.savingMyConfig = true;
    const payload = this.toPrefs(this.draftMyWidgets);
    this.svc.saveMyConfig(payload).subscribe({
      next: cfg => {
        this.savingMyConfig = false;
        this.showToast('Personal dashboard saved');
        this.applyConfig(cfg);
      },
      error: () => {
        this.savingMyConfig = false;
        this.showToast('Could not save layout');
        this.cdr.markForCheck();
      },
    });
  }

  resetMyLayout(): void {
    this.savingMyConfig = true;
    this.svc.resetMyConfig().subscribe({
      next: cfg => {
        this.savingMyConfig = false;
        this.draftMyWidgets = cfg.widgets.map(w => ({ ...w }));
        this.showToast('Reset to role defaults');
        this.applyConfig(cfg);
      },
      error: () => {
        this.savingMyConfig = false;
        this.showToast('Could not reset layout');
        this.cdr.markForCheck();
      },
    });
  }

  loadRoleConfig(roleCode: string): void {
    const code = (roleCode || 'USER').trim().toUpperCase();
    this.roleCodeToEdit = code;
    this.roleCodeInput = code;
    this.loadingRoleConfig = true;
    this.cdr.markForCheck();
    this.svc.getRoleConfig(code).subscribe({
      next: cfg => {
        this.roleConfigSource = cfg.source;
        this.draftRoleWidgets = cfg.widgets.map(w => ({ ...w }));
        this.loadingRoleConfig = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingRoleConfig = false;
        this.showToast('Failed to load role config');
        this.cdr.markForCheck();
      },
    });
  }

  saveRoleLayout(): void {
    this.savingRoleConfig = true;
    const payload = this.toPrefs(this.draftRoleWidgets);
    this.svc.saveRoleConfig(this.roleCodeToEdit, payload).subscribe({
      next: cfg => {
        this.savingRoleConfig = false;
        this.roleConfigSource = cfg.source;
        this.draftRoleWidgets = cfg.widgets.map(w => ({ ...w }));
        this.showToast(`Saved defaults for ${this.roleCodeToEdit}`);
        if (this.configSource === 'ROLE' && (this.role === this.roleCodeToEdit || this.auth.currentUser?.roleCode === this.roleCodeToEdit)) {
          this.loadConfigAndWidgets();
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.savingRoleConfig = false;
        this.showToast('Failed to save role config');
        this.cdr.markForCheck();
      },
    });
  }

  resetRoleLayout(): void {
    this.savingRoleConfig = true;
    this.svc.resetRoleConfig(this.roleCodeToEdit).subscribe({
      next: cfg => {
        this.savingRoleConfig = false;
        this.roleConfigSource = cfg.source;
        this.draftRoleWidgets = cfg.widgets.map(w => ({ ...w }));
        this.showToast(`Reset ${this.roleCodeToEdit} to built-in defaults`);
        this.cdr.markForCheck();
      },
      error: () => {
        this.savingRoleConfig = false;
        this.showToast('Failed to reset role config');
        this.cdr.markForCheck();
      },
    });
  }

  private toPrefs(list: WidgetItemDto[]): WidgetPrefInput[] {
    return list.map((w, i) => ({
      widgetKey: w.widgetKey,
      enabled: w.enabled,
      sortOrder: (i + 1) * 10,
      colSpan: w.colSpan,
      settingsJson: w.settingsJson || '{}',
    }));
  }

  private showToast(msg: string): void {
    this.configToast = msg;
    this.cdr.markForCheck();
    setTimeout(() => {
      if (this.configToast === msg) {
        this.configToast = null;
        this.cdr.markForCheck();
      }
    }, 3000);
  }

  // ── Quick Actions & Computed Labels ──────────────────────────────────────

  get quickActions(): QuickAction[] {
    if (this.role === 'SUPER_ADMIN') {
      return [
        { label: 'AI Assistant', desc: 'Chat & run tools', icon: 'smart_toy', color: '#4338ca', route: '/ai' },
        { label: 'AI Agents', desc: 'Configure & embed', icon: 'psychology', color: '#7c3aed', route: '/settings/ai/agents' },
        { label: 'Tenants', desc: 'Monitor & approve', icon: 'apartment', color: '#0891b2', route: '/settings/tenants' },
        { label: 'Tools & APIs', desc: 'MCP & OpenAPI', icon: 'hub', color: '#059669', route: '/settings/ai/tools/mcp' },
        { label: 'Knowledge Base', desc: 'RAG collections', icon: 'menu_book', color: '#d97706', route: '/settings/ai/knowledge' },
        { label: 'Roles', desc: 'RBAC & permissions', icon: 'admin_panel_settings', color: '#dc2626', route: '/settings/roles' },
      ];
    }
    if (this.role === 'TENANT_ADMIN') {
      return [
        { label: 'AI Assistant', desc: 'Chat & run tools', icon: 'smart_toy', color: '#4338ca', route: '/ai' },
        { label: 'New Agent', desc: 'Build & publish', icon: 'add_circle_outline', color: '#7c3aed', route: '/settings/ai/agents' },
        { label: 'Knowledge', desc: 'Upload RAG docs', icon: 'menu_book', color: '#d97706', route: '/settings/ai/knowledge' },
        { label: 'Tools & APIs', desc: 'MCP & REST APIs', icon: 'hub', color: '#059669', route: '/settings/ai/tools/mcp' },
        { label: 'Invite Member', desc: 'Add teammates', icon: 'person_add', color: '#0891b2', route: '/settings/members' },
        { label: 'Email Campaign', desc: 'Reach audiences', icon: 'send', color: '#dc2626', route: '/email' },
      ];
    }
    return [];
  }

  get greeting(): string {
    const h = this.currentHour;
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  get firstName(): string {
    return this.auth.currentUser?.name?.split(' ')[0] ?? 'there';
  }

  get heroTitle(): string {
    if (this.role === 'SUPER_ADMIN') {
      if (this.scopeTenant === 'ALL') return 'Platform Control Tower';
      const found = this.availableTenants.find(t => t.tenantSchema === this.scopeTenant);
      return found?.displayName || this.scopeTenant;
    }
    return this.auth.currentUser?.tenant?.tenantName || 'Corvia Workspace';
  }

  get heroBadge(): string {
    if (this.role === 'SUPER_ADMIN') return this.scopeTenant === 'ALL' ? 'SUPER ADMIN · ALL TENANTS' : `VIEWING · ${this.scopeTenant}`;
    if (this.role === 'TENANT_ADMIN') return `TENANT ADMIN · ${this.auth.currentUser?.tenant?.plan || 'PRO'}`;
    return 'MY WORKSPACE';
  }

  get maxActivityCount(): number {
    const series = this.myStats?.activitySeries ?? [];
    return Math.max(1, ...series.map(p => p.count));
  }

  // ── Formatters ───────────────────────────────────────────────────────────

  trackWidget(_: number, w: WidgetItemDto): string {
    return w.widgetKey;
  }

  formatNumber(n: number | undefined | null): string {
    const v = n ?? 0;
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(1) + 'M';
    if (v >= 1_000) return (v / 1_000).toFixed(1) + 'K';
    return String(v);
  }

  formatLatency(ms: number | undefined | null): string {
    const v = ms ?? 0;
    if (v <= 0) return '—';
    if (v >= 1000) return (v / 1000).toFixed(2) + 's';
    return `${Math.round(v)}ms`;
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

  providerColor(provider: string): string {
    return ({
      gemini: '#4338ca',
      openai: '#059669',
      anthropic: '#d97706',
      ollama: '#7c3aed',
    } as Record<string, string>)[(provider || '').toLowerCase()] ?? '#6366f1';
  }

  errorChipClass(pct: number): string {
    if (pct >= 5) return 'db-chip--red';
    if (pct >= 1) return 'db-chip--amber';
    return 'db-chip--green';
  }

  deltaClass(pct: number): string {
    if (pct > 0) return 'db-delta--up';
    if (pct < 0) return 'db-delta--down';
    return 'db-delta--flat';
  }

  notifEventIcon(eventType: string): string {
    return ({
      AUTH_LOGIN: 'login',
      AUTH_MFA_FAILED: 'security',
      MEMBER_INVITED: 'person_add',
      MEMBER_JOINED: 'how_to_reg',
      ROLE_CHANGED: 'admin_panel_settings',
      SECURITY_ALERT: 'gpp_bad',
      SYSTEM_ANNOUNCEMENT: 'campaign',
      NEW_MESSAGE: 'chat_bubble',
    } as Record<string, string>)[eventType] ?? 'notifications';
  }

  notifEventColor(eventType: string): string {
    return ({
      AUTH_MFA_FAILED: '#dc2626',
      SECURITY_ALERT: '#dc2626',
      MEMBER_INVITED: '#0891b2',
      MEMBER_JOINED: '#059669',
      ROLE_CHANGED: '#d97706',
      NEW_MESSAGE: '#4338ca',
    } as Record<string, string>)[eventType] ?? '#7c3aed';
  }
}

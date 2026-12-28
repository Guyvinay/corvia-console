import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, forkJoin, map, catchError, of, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AgentPerformanceItem,
  AiDashboardSummary,
  AiKpiSummary,
  BreakdownItem,
  DashboardConfigResponse,
  DashboardRange,
  DashboardRole,
  DashboardSummary,
  ModelUsageItem,
  MyStatsWidgetData,
  PagedTenantLeaderboard,
  RagHealthSummary,
  RecentErrorItem,
  RecentMessage,
  RecentNotification,
  TenantLeaderboardItem,
  TenantOption,
  TimeSeriesPoint,
  ToolHealthSummary,
  UserWorkspaceResponse,
  WidgetPrefInput,
} from '../dashboard.models';

import { EmailSenderService } from '../../email-sender/services/email-sender.service';
import { UrlShortenerService } from '../../url-shortener/services/url-shortener.service';
import { NotificationListResponse } from '../../notification-center/notification-center.models';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly configBase = `${environment.authUrl}/api/v1/dashboard`;
  private readonly aiBase = `${environment.aiUrl}/api/v1/dashboard`;

  constructor(
    private http: HttpClient,
    private emailService: EmailSenderService,
    private linkService: UrlShortenerService,
  ) {}

  // ── Identity & Configurable Widget Layout ─────────────────────────────────

  getDashboardRole(): Observable<{ role: DashboardRole }> {
    return this.http.get<{ role: DashboardRole }>(`${this.aiBase}/role`);
  }

  getConfig(): Observable<DashboardConfigResponse> {
    return this.http.get<DashboardConfigResponse>(`${this.configBase}/config`);
  }

  saveMyConfig(widgets: WidgetPrefInput[]): Observable<DashboardConfigResponse> {
    return this.http.put<DashboardConfigResponse>(`${this.configBase}/config/me`, { widgets });
  }

  resetMyConfig(): Observable<DashboardConfigResponse> {
    return this.http.delete<DashboardConfigResponse>(`${this.configBase}/config/me`);
  }

  getRoleConfig(roleCode: string): Observable<DashboardConfigResponse> {
    return this.http.get<DashboardConfigResponse>(`${this.configBase}/config/roles/${encodeURIComponent(roleCode)}`);
  }

  saveRoleConfig(roleCode: string, widgets: WidgetPrefInput[]): Observable<DashboardConfigResponse> {
    return this.http.put<DashboardConfigResponse>(`${this.configBase}/config/roles/${encodeURIComponent(roleCode)}`, { widgets });
  }

  resetRoleConfig(roleCode: string): Observable<DashboardConfigResponse> {
    return this.http.delete<DashboardConfigResponse>(`${this.configBase}/config/roles/${encodeURIComponent(roleCode)}`);
  }

  // ── Scalable Widget-by-Widget Endpoints ───────────────────────────────────

  getTenantOptions(): Observable<TenantOption[]> {
    return this.http.get<TenantOption[]>(`${this.aiBase}/tenants/options`);
  }

  getKpisWidget(range: DashboardRange, tenantSchema?: string): Observable<AiKpiSummary> {
    return this.http.get<AiKpiSummary>(`${this.aiBase}/widgets/kpis`, { params: this.buildParams(range, tenantSchema) });
  }

  getTrendWidget(range: DashboardRange, tenantSchema?: string): Observable<TimeSeriesPoint[]> {
    return this.http.get<TimeSeriesPoint[]>(`${this.aiBase}/widgets/trend`, { params: this.buildParams(range, tenantSchema) });
  }

  getSourcesWidget(range: DashboardRange, tenantSchema?: string): Observable<BreakdownItem[]> {
    return this.http.get<BreakdownItem[]>(`${this.aiBase}/widgets/sources`, { params: this.buildParams(range, tenantSchema) });
  }

  getModelsWidget(range: DashboardRange, tenantSchema?: string, limit = 6): Observable<ModelUsageItem[]> {
    return this.http.get<ModelUsageItem[]>(`${this.aiBase}/widgets/models`, {
      params: this.buildParams(range, tenantSchema).set('limit', String(limit)),
    });
  }

  getAgentsWidget(range: DashboardRange, tenantSchema?: string, limit = 8): Observable<AgentPerformanceItem[]> {
    return this.http.get<AgentPerformanceItem[]>(`${this.aiBase}/widgets/agents`, {
      params: this.buildParams(range, tenantSchema).set('limit', String(limit)),
    });
  }

  getToolHealthWidget(range: DashboardRange, tenantSchema?: string): Observable<ToolHealthSummary> {
    return this.http.get<ToolHealthSummary>(`${this.aiBase}/widgets/tool-health`, {
      params: this.buildParams(range, tenantSchema),
    });
  }

  getRagHealthWidget(tenantSchema?: string): Observable<RagHealthSummary> {
    let params = new HttpParams();
    if (tenantSchema && tenantSchema.trim()) params = params.set('tenantSchema', tenantSchema.trim());
    return this.http.get<RagHealthSummary>(`${this.aiBase}/widgets/rag-health`, { params });
  }

  getRecentErrorsWidget(range: DashboardRange, tenantSchema?: string, limit = 8): Observable<RecentErrorItem[]> {
    return this.http.get<RecentErrorItem[]>(`${this.aiBase}/widgets/recent-errors`, {
      params: this.buildParams(range, tenantSchema).set('limit', String(limit)),
    });
  }

  getTenantsWidget(range: DashboardRange, page = 0, size = 10): Observable<PagedTenantLeaderboard> {
    const params = new HttpParams()
      .set('range', range)
      .set('page', String(page))
      .set('size', String(size));
    return this.http.get<PagedTenantLeaderboard>(`${this.aiBase}/widgets/tenants`, { params });
  }

  getMyAgentsWidget(limit = 6): Observable<UserWorkspaceResponse['availableAgents']> {
    return this.http.get<UserWorkspaceResponse['availableAgents']>(`${this.aiBase}/widgets/my-agents`, {
      params: new HttpParams().set('limit', String(limit)),
    });
  }

  getMyConversationsWidget(limit = 5): Observable<UserWorkspaceResponse['recentConversations']> {
    return this.http.get<UserWorkspaceResponse['recentConversations']>(`${this.aiBase}/widgets/my-conversations`, {
      params: new HttpParams().set('limit', String(limit)),
    });
  }

  getMyStatsWidget(range: DashboardRange = '7d'): Observable<MyStatsWidgetData> {
    return this.http.get<MyStatsWidgetData>(`${this.aiBase}/widgets/my-stats`, {
      params: new HttpParams().set('range', range),
    });
  }

  // ── Legacy endpoints (kept for compatibility) ─────────────────────────────

  getAiSummary(range: DashboardRange = '7d', tenantSchema?: string): Observable<AiDashboardSummary> {
    return this.http.get<AiDashboardSummary>(`${this.aiBase}/summary`, { params: this.buildParams(range, tenantSchema) });
  }

  getTenantLeaderboard(range: DashboardRange = '7d'): Observable<TenantLeaderboardItem[]> {
    return this.http.get<TenantLeaderboardItem[]>(`${this.aiBase}/tenants`, { params: new HttpParams().set('range', range) });
  }

  getUserWorkspace(): Observable<UserWorkspaceResponse> {
    return this.http.get<UserWorkspaceResponse>(`${this.aiBase}/user-workspace`);
  }

  // ── Secondary Channels fan-out (Email + Links) ────────────────────────────

  getChannelsSummary(): Observable<DashboardSummary> {
    return forkJoin({
      email: this.emailService.getStats().pipe(
        map(r => ({
          totalSent: r.data?.totalSent ?? 0,
          sentToday: r.data?.sentToday ?? 0,
          openRate: r.data?.openRate ?? 0,
          clickRate: r.data?.clickRate ?? 0,
          campaigns: r.data?.totalCampaigns ?? 0,
          activeCampaigns: r.data?.activeCampaigns ?? 0,
        })),
        catchError(() => of({ totalSent: 0, sentToday: 0, openRate: 0, clickRate: 0, campaigns: 0, activeCampaigns: 0 })),
      ),
      links: this.linkService.getStats().pipe(
        map(r => ({
          totalLinks: r.totalLinks ?? 0,
          activeLinks: r.activeLinks ?? 0,
          totalClicks: r.totalClicks ?? 0,
          clicksToday: r.clicksToday ?? 0,
          topLinks: (r.topLinks ?? []).slice(0, 3),
        })),
        catchError(() => of({ totalLinks: 0, activeLinks: 0, totalClicks: 0, clicksToday: 0, topLinks: [] })),
      ),
    }).pipe(
      map(({ email, links }) => ({
        email,
        links,
        members: { total: 0, admins: 0, members: 0, viewers: 0, recentJoined: [] },
      })),
    );
  }

  getRecentMessages(currentUserEmail: string): Observable<RecentMessage[]> {
    return this.http
      .get<string[]>(`${environment.emailUrl}/api/chat/conversations`, {
        params: { user: currentUserEmail },
      })
      .pipe(
        switchMap(peers => {
          if (!peers?.length) return of([]);
          const calls = peers.slice(0, 5).map(peer =>
            this.http
              .get<any[]>(`${environment.emailUrl}/api/chat/history/private`, {
                params: { userA: currentUserEmail, userB: peer },
              })
              .pipe(
                map(msgs => {
                  const last = msgs?.[msgs.length - 1];
                  if (!last) return null;
                  return {
                    id: peer,
                    senderName: last.senderName ?? peer,
                    senderEmail: last.sender ?? peer,
                    preview: (last.content ?? '').slice(0, 80),
                    isRead: last.sender === currentUserEmail || !!last.read,
                    sentAt: last.timestamp ?? last.sentAt ?? new Date().toISOString(),
                  } as RecentMessage;
                }),
                catchError(() => of(null)),
              ),
          );
          return forkJoin(calls).pipe(
            map(results => results.filter((r): r is RecentMessage => r !== null)),
          );
        }),
        catchError(() => of([])),
      );
  }

  getRecentNotifications(size = 8): Observable<RecentNotification[]> {
    return this.http
      .get<NotificationListResponse>(
        `${environment.emailUrl}/api/v1.0/notifications`,
        { params: { size: String(size) } },
      )
      .pipe(
        map(r =>
          (r.notifications ?? []).map(n => ({
            id: n.id,
            title: n.title,
            body: n.body,
            eventType: n.eventType,
            status: n.status,
            createdAt: n.createdAt,
          } as RecentNotification)),
        ),
        catchError(() => of([])),
      );
  }

  private buildParams(range: DashboardRange, tenantSchema?: string): HttpParams {
    let params = new HttpParams().set('range', range);
    if (tenantSchema && tenantSchema.trim()) {
      params = params.set('tenantSchema', tenantSchema.trim());
    }
    return params;
  }
}

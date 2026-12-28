import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, forkJoin, map, catchError, of, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AiDashboardSummary,
  DashboardRange,
  DashboardRole,
  DashboardSummary,
  RecentMessage,
  RecentNotification,
  TenantLeaderboardItem,
  UserWorkspaceResponse,
} from '../dashboard.models';

import { EmailSenderService } from '../../email-sender/services/email-sender.service';
import { UrlShortenerService } from '../../url-shortener/services/url-shortener.service';
import { NotificationListResponse } from '../../notification-center/notification-center.models';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly aiBase = `${environment.aiUrl}/api/v1/dashboard`;

  constructor(
    private http: HttpClient,
    private emailService: EmailSenderService,
    private linkService: UrlShortenerService,
  ) {}

  // ── AI-First Command Dashboard Endpoints ──────────────────────────────────

  getDashboardRole(): Observable<{ role: DashboardRole }> {
    return this.http.get<{ role: DashboardRole }>(`${this.aiBase}/role`);
  }

  getAiSummary(range: DashboardRange = '7d', tenantSchema?: string): Observable<AiDashboardSummary> {
    let params = new HttpParams().set('range', range);
    if (tenantSchema && tenantSchema.trim()) {
      params = params.set('tenantSchema', tenantSchema.trim());
    }
    return this.http.get<AiDashboardSummary>(`${this.aiBase}/summary`, { params });
  }

  getTenantLeaderboard(range: DashboardRange = '7d'): Observable<TenantLeaderboardItem[]> {
    const params = new HttpParams().set('range', range);
    return this.http.get<TenantLeaderboardItem[]>(`${this.aiBase}/tenants`, { params });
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

  // ── Messages ──────────────────────────────────────────────────────────────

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

  // ── Notifications ─────────────────────────────────────────────────────────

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
}

import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, map, catchError, of, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  DashboardSummary, RecentMessage, RecentNotification,
} from '../dashboard.models';

import { EmailSenderService } from '../../email-sender/services/email-sender.service';
import { UrlShortenerService } from '../../url-shortener/services/url-shortener.service';
import { NotificationListResponse } from '../../notification-center/notification-center.models';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly authBase = `${environment.authUrl}/api/v1.0`;

  constructor(
    private http: HttpClient,
    private emailService: EmailSenderService,
    private linkService: UrlShortenerService,
  ) {}

  // ── Single aggregated endpoint (preferred once backend implements it) ─────
  getSummary(): Observable<DashboardSummary> {
    return this.http.get<DashboardSummary>(`${this.authBase}/dashboard/summary`);
  }

  // ── Fan-out from individual services (current default) ───────────────────
  getSummaryFanOut(): Observable<Partial<DashboardSummary>> {
    return forkJoin({
      email: this.emailService.getStats().pipe(
        map(r => ({
          totalSent:       r.data?.totalSent       ?? 0,
          sentToday:       r.data?.sentToday        ?? 0,
          openRate:        r.data?.openRate         ?? 0,
          clickRate:       r.data?.clickRate        ?? 0,
          campaigns:       r.data?.totalCampaigns   ?? 0,
          activeCampaigns: r.data?.activeCampaigns  ?? 0,
        })),
        catchError(() => of({ totalSent: 0, sentToday: 0, openRate: 0, clickRate: 0, campaigns: 0, activeCampaigns: 0 })),
      ),
      links: this.linkService.getStats().pipe(
        map(r => ({
          totalLinks:  r.totalLinks  ?? 0,
          activeLinks: r.activeLinks ?? 0,
          totalClicks: r.totalClicks ?? 0,
          clicksToday: r.clicksToday ?? 0,
          topLinks:    (r.topLinks ?? []).slice(0, 3),
        })),
        catchError(() => of({ totalLinks: 0, activeLinks: 0, totalClicks: 0, clicksToday: 0, topLinks: [] })),
      ),
    }).pipe(
      map(({ email, links }) => ({
        email:          email   as any,
        links:          links   as any,
        members:        { total: 0, admins: 0, members: 0, viewers: 0, recentJoined: [] },
      })),
    );
  }

  // ── Messages — fetch conversations then last message per peer ─────────────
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
                    id:          peer,
                    senderName:  last.senderName ?? peer,
                    senderEmail: last.sender     ?? peer,
                    preview:     (last.content   ?? '').slice(0, 80),
                    isRead:      last.sender === currentUserEmail || !!last.read,
                    sentAt:      last.timestamp  ?? last.sentAt ?? new Date().toISOString(),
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

  // ── Notifications — latest 5 for the current user ─────────────────────────
  getRecentNotifications(): Observable<RecentNotification[]> {
    return this.http
      .get<NotificationListResponse>(
        `${environment.emailUrl}/api/v1.0/notifications`,
        {
          params: { size: '5' },
        }
      )
      .pipe(
        map(r =>
          r.notifications.map(n => ({
            id: n.id,
            title: n.title,
            body: n.body,
            eventType: n.eventType,
            status: n.status,
            createdAt: n.createdAt,
          } as RecentNotification))
        ),
        catchError(() => of([]))
      );
  }
}

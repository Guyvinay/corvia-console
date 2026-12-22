import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  Notification, NotificationListResponse, NotificationFilter,
  NotificationPreferencesResponse, NotificationPreference,
} from '../notification-center.models';

@Injectable({ providedIn: 'root' })
export class NotificationCenterService {
  private readonly base = `${environment.emailUrl}/api/v1.0/notifications`;

  constructor(private http: HttpClient) {}

  // ── List ──────────────────────────────────────────────────────────────────

  getNotifications(filter: NotificationFilter = {}): Observable<NotificationListResponse> {
    let params = new HttpParams();
    if (filter.status    && filter.status !== 'ALL') params = params.set('status',    filter.status);
    if (filter.eventType) params = params.set('eventType', filter.eventType);
    if (filter.priority)  params = params.set('priority',  filter.priority);
    if (filter.page != null) params = params.set('page', filter.page);
    if (filter.size != null) params = params.set('size', filter.size ?? 30);
    return this.http.get<NotificationListResponse>(`${this.base}`, { params });
  }

  // ── Status mutations ──────────────────────────────────────────────────────

  markRead(id: string): Observable<Notification> {
    return this.http.patch<Notification>(`${this.base}/${id}/read`, {});
  }

  markAllRead(): Observable<void> {
    return this.http.patch<void>(`${this.base}/read-all`, {});
  }

  archive(id: string): Observable<Notification> {
    return this.http.patch<Notification>(`${this.base}/${id}/archive`, {});
  }

  unarchive(id: string): Observable<Notification> {
    return this.http.patch<Notification>(`${this.base}/${id}/unarchive`, {});
  }

  archiveAll(): Observable<void> {
    return this.http.patch<void>(`${this.base}/archive-all`, {});
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  // ── Preferences ───────────────────────────────────────────────────────────

  getPreferences(): Observable<NotificationPreference[]> {
    return this.http.get<NotificationPreference[]>(`${this.base}/preferences`);
  }

  updatePreference(eventType: string, pref: Partial<NotificationPreference>): Observable<NotificationPreference> {
    return this.http.patch<NotificationPreference>(`${this.base}/preferences/${eventType}`, pref);
  }

  updateAllPreferences(preferences: NotificationPreference[]): Observable<NotificationPreference[]> {
    return this.http.put<NotificationPreference[]>(`${this.base}/preferences`, { preferences });
  }
}

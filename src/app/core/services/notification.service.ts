import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { AppNotification } from '../models/notification.model';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

/**
 * Receives NOTIFICATION frames from ChatService and exposes two streams:
 *
 *   notifications$  — full list, newest first (drives the bell panel)
 *   toast$          — single emission per notification (drives the toast overlay)
 *   unreadCount$    — badge on the bell icon
 *
 * ChatService calls handleNotification() whenever it receives a frame
 * with frameType === "NOTIFICATION".
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {

  private _notifications$ = new BehaviorSubject<AppNotification[]>([]);
  private _toast$         = new Subject<AppNotification>();
  private _unreadCount$   = new BehaviorSubject<number>(0);

  readonly notifications$ = this._notifications$.asObservable();
  readonly toast$         = this._toast$.asObservable();
  readonly unreadCount$   = this._unreadCount$.asObservable();

  private readonly base = `${environment.emailUrl}/device-tokens`;

  constructor(
    private http: HttpClient,
  ) { }

  /** Called by ChatService.handleIncoming() when frameType === "NOTIFICATION" */
  handleNotification(raw: any): void {
    if (!raw) return;

    const notification: AppNotification = {
      notificationId: String(raw.notificationId || raw.id || `notif_${Date.now()}`),
      frameType: 'NOTIFICATION',
      type: raw.type || raw.eventType || 'SYSTEM',
      title: raw.title || 'Notification',
      body: raw.body || '',
      actionUrl: raw.actionUrl || null,
      createdAt: raw.createdAt || new Date().toISOString(),
      read: false,
    };

    // Prepend to list (avoid duplicates if re-delivered)
    const current = this._notifications$.value;
    const exists = current.some(n => n.notificationId === notification.notificationId);
    const updated = exists ? current : [notification, ...current];

    this._notifications$.next(updated);
    this._unreadCount$.next(updated.filter(n => !n.read).length);

    // Emit to toast overlay
    this._toast$.next(notification);
  }

  markAllRead(): void {
    const updated = this._notifications$.value.map(n => ({ ...n, read: true }));
    this._notifications$.next(updated);
    this._unreadCount$.next(0);
  }

  markRead(notificationId: string): void {
    const updated = this._notifications$.value.map(n =>
      n.notificationId === notificationId ? { ...n, read: true } : n
    );
    this._notifications$.next(updated);
    this._unreadCount$.next(updated.filter(n => !n.read).length);
  }

  clear(): void {
    this._notifications$.next([]);
    this._unreadCount$.next(0);
  }

  register(token: string) {

      return this.http.post(
          this.base,
          {
              token,
              platform: 'WEB'
          }
      );

  }

}

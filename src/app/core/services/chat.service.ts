import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, EMPTY, forkJoin, map, Observable, Subject, take, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

import {
  Conversation, ChatMessage,
  IncomingMessage, WsStatus,
  UserPresence,
  WsEnvelope,
  PresencePayload,
  ChatAttachment,
  TypingPayload,
} from '../../features/chat/chat.models';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';

// Stable colour pool for peer avatars
const AVATAR_COLORS: { bg: string; fg: string }[] = [
  { bg: '#d1fae5', fg: '#065f46' },
  { bg: '#fef3c7', fg: '#92400e' },
  { bg: '#ede9fe', fg: '#4338ca' },
  { bg: '#fce7f3', fg: '#831843' },
  { bg: '#e0f2fe', fg: '#0c4a6e' },
  { bg: '#f3e8ff', fg: '#581c87' },
];

function colorForEmail(email: string): { bg: string; fg: string } {
  let hash = 0;
  for (let i = 0; i < email.length; i++) hash = email.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function initials(name: string | undefined | null): string {
  if (!name) return '?';
  const clean = name.trim();
  if (clean.includes('@')) {
    const local = clean.split('@')[0];
    const parts = local.split(/[._-]/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return local.slice(0, 2).toUpperCase();
  }
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

@Injectable({ providedIn: 'root' })
export class ChatService implements OnDestroy {

  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly WS_URL = `${environment.emailUrl.replace('http', 'ws')}/ws`;

  private pingTimer: ReturnType<typeof setInterval> | null = null;

  // ── Public observables ────────────────────────────────────────────────────
  private _status$ = new BehaviorSubject<WsStatus>('disconnected');
  private _conversations$ = new BehaviorSubject<Conversation[]>([]);
  private _totalUnread$ = new BehaviorSubject<number>(0);
  private _newMessage$ = new Subject<ChatMessage>();
  private _typing$ = new Subject<TypingPayload>();

  readonly status$ = this._status$.asObservable();
  readonly conversations$ = this._conversations$.asObservable();
  readonly totalUnread$ = this._totalUnread$.asObservable();
  readonly newMessage$ = this._newMessage$.asObservable();
  readonly typing$ = this._typing$.asObservable();

  private reconnectAttempts = 0;
  private readonly MAX_RETRIES = 10;

  private _activePresence$ = new BehaviorSubject<UserPresence | null>(null);
  public activePresence$ = this._activePresence$.asObservable();

  constructor(private authService: AuthService, private notificationService: NotificationService) { }

  // ── Connection lifecycle ──────────────────────────────────────────────────
  connect(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      console.log('[WS] Already connected');
      return;
    }

    const token = this.authService.getToken();
    if (!token) {
      console.warn('[WS] No token found, skipping connection');
      return;
    }

    console.log('[WS] Connecting to:', this.WS_URL);

    this._status$.next('connecting');

    this.ws = new WebSocket(`${this.WS_URL}`, [token]);

    this.ws.onopen = () => {
      console.log('[WS] Connected');
      this.reconnectAttempts = 0;
      this._status$.next('connected');

      if (this.reconnectTimer) {
        console.log('[WS] Clearing reconnect timer');
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.startHeartbeat();
      // this.loadConversations();
    };

    this.ws.onmessage = (event) => {
      if (!event?.data) return;

      let payload: unknown;

      try {
        payload = typeof event.data === 'string'
          ? JSON.parse(event.data)
          : event.data;
      } catch (err) {
        console.error('[WS] Invalid JSON payload:', event.data, err);
        return;
      }

      const envelope = payload as WsEnvelope;

      switch (envelope.type) {

        case 'CHAT_MESSAGE':
          this.handleIncoming(
            envelope.payload as IncomingMessage
          );
          break;

        case 'TYPING':
          this._typing$.next(envelope.payload as TypingPayload);
          break;

        case 'NOTIFICATION':
          this.notificationService.handleNotification(
            envelope.payload
          );
          break;

        case 'PRESENCE_UPDATE':
          this.handlePresence(
            envelope.payload as PresencePayload
          );
          break;

        case 'PONG':
          console.debug('[WS] Pong');
          break;

        case 'ERROR':
          console.error('[WS] Error', envelope.payload);
          break;

        default:
          console.warn('[WS] Unknown type', envelope);
      }
    };

    this.ws.onclose = (event) => {
      console.warn('[WS] Connection closed', {
        code: event.code,
        reason: event.reason,
        wasClean: event.wasClean
      });

      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }

      this._status$.next('disconnected');
      this.scheduleReconnect();
    };

    this.ws.onerror = (err) => {
      console.error('[WS] Error occurred', err);
    };
  }

  private handlePresence(msg: UserPresence): void {
    const updated = this._conversations$.value.map(c => {
      if (c.peerEmail !== msg.username) {
        return c;
      }
      return {
        ...c,
        online: msg.status === 'ONLINE',
        lastSeen: new Date(msg.at)
      };
    });

    this._conversations$.next(updated);

    this._activePresence$.next(msg);
  }

  disconnect(): void {
    console.log('[WS] Disconnecting...');

    if (this.reconnectTimer) {
      console.log('[WS] Clearing reconnect timer');
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }


    this.ws?.close();
    this.ws = null;

    this._status$.next('disconnected');
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      console.log('[WS] Reconnect already scheduled');
      return;
    }

    if (this.reconnectAttempts >= this.MAX_RETRIES) {
      console.error('[WS] Max reconnect attempts reached. Giving up.');
      return;
    }

    this.reconnectAttempts++;

    const delay = Math.min(1000 * this.reconnectAttempts, 10000);

    console.log(`[WS] Scheduling reconnect attempt #${this.reconnectAttempts} in ${delay}ms`);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  // ── Send ──────────────────────────────────────────────────────────────────

  sendTyping(recipientEmail: string, isTyping: boolean): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const payload = {
      type: 'TYPING',
      payload: {
        recipientUsername: recipientEmail,
        isTyping
      }
    };
    this.ws.send(JSON.stringify(payload));
  }

  sendMessage(receiverEmail: string, text: string, attachment?: ChatAttachment): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.warn('[WS] Cannot send message — socket not open');
      return false;
    }

    const payload = {
      type: 'CHAT_PRIVATE',
      payload: {
        recipientUsername: receiverEmail,
        content: text.trim(),
        attachment: attachment ?? null
      }
    };

    console.log('[WS] Sending message:', payload);

    this.ws.send(JSON.stringify(payload));

    // Optimistically add to local state
    const me = this.authService.currentUser;
    if (!me) return true;

    const msg: ChatMessage = {
      id: `${Date.now()}-local`,
      senderEmail: me.email,
      senderName: me.name,
      message: text.trim(),
      timestamp: new Date(),
      mine: true,
      status: 'sent',
      attachment,
    };

    this.upsertMessage(receiverEmail, msg);
    return true;
  }

  // ── Conversations API ─────────────────────────────────────────────────────

  getConversation(peerEmail: string): Conversation | undefined {
    return this._conversations$.value.find(c => c.peerEmail === peerEmail);
  }

  openConversation(peerEmail: string, peerName: string): void {
    const existing = this.getConversation(peerEmail);
    if (!existing) {
      const color = colorForEmail(peerEmail);
      const convo: Conversation = {
        peerEmail,
        peerName,
        peerInitials: initials(peerName),
        peerAvatarColor: color.bg,
        lastMessage: '',
        lastMessageTime: null,
        unreadCount: 0,
        online: false,
        messages: [],
        lastSeen: new Date()
      };
      this._conversations$.next([convo, ...this._conversations$.value]);
    }
  }

  markRead(peerEmail: string): void {
    const convos = this._conversations$.value.map(c =>
      c.peerEmail === peerEmail ? { ...c, unreadCount: 0 } : c
    );
    this._conversations$.next(convos);
    this.recalcUnread(convos);
  }

  // ── Internal ──────────────────────────────────────────────────────────────
  private handleIncoming(incoming: IncomingMessage): void {

    const me = this.authService.currentUser;

    if (!me) {
      return;
    }

    const peerEmail =
      incoming.from === me.email
        ? incoming.to!
        : incoming.from;

    const msg: ChatMessage = {
      id: `${incoming.from}-${incoming.sentAt}`,
      senderEmail: incoming.from,
      senderName: incoming.from,
      message: incoming.content,
      timestamp: new Date(incoming.sentAt),
      mine: incoming.from === me.email,
      status: 'delivered',
      attachment: incoming.attachment ?? undefined
    };

    this.upsertMessage(peerEmail, msg);

    //
    // Update message cache
    //
    const key = this.buildKey(me.email, peerEmail);
    const cachedMessages = this.messageCache.get(key) ?? [];

    const updatedMessages = [...cachedMessages, msg];

    this.messageCache.set(
      key,
      updatedMessages
    );

    //
    // Update active chat window
    //
    this.activeMessagesSubject.next(
      updatedMessages
    );

    this._newMessage$.next(msg);
  }

  private startHeartbeat(): void {

    if (this.pingTimer) {
      clearInterval(this.pingTimer);
    }

    this.pingTimer = setInterval(() => {

      if (this.ws?.readyState !== WebSocket.OPEN) {
        return;
      }

      this.ws.send(JSON.stringify({
        type: 'PING',
        payload: {}
      }));

    }, 30000);
  }


  private upsertMessage(peerEmail: string, msg: ChatMessage, peerName?: string): void {
    console.log('[WS] Upserting message for:', peerEmail);
    let convos = [...this._conversations$.value];
    const idx = convos.findIndex(c => c.peerEmail === peerEmail);

    if (idx === -1) {
      const color = colorForEmail(peerEmail);
      const name = peerName ?? peerEmail;
      convos = [{
        peerEmail,
        peerName: name,
        peerInitials: initials(name),
        peerAvatarColor: color.bg,
        lastMessage: msg.message,
        lastMessageTime: msg.timestamp,
        unreadCount: msg.mine ? 0 : 1,
        online: false,
        messages: [msg],
        lastSeen: new Date()
      }, ...convos];
    } else {
      const convo = convos[idx];
      convos[idx] = {
        ...convo,
        messages: [...convo.messages, msg],
        lastMessage: msg.message,
        lastMessageTime: msg.timestamp,
        unreadCount: msg.mine ? convo.unreadCount : convo.unreadCount + 1,
      };
      // Bubble updated convo to top
      convos = [convos[idx], ...convos.filter((_, i) => i !== idx)];
    }

    this._conversations$.next(convos);
    this.recalcUnread(convos);
  }

  private recalcUnread(convos: Conversation[]): void {
    this._totalUnread$.next(convos.reduce((sum, c) => sum + c.unreadCount, 0));
  }

  private activeMessagesSubject = new BehaviorSubject<ChatMessage[]>([]);
  activeMessages$ = this.activeMessagesSubject.asObservable();
  private messageCache = new Map<string, ChatMessage[]>();

  private buildKey(userA: string, userB: string): string {
    return [userA, userB].sort().join('_'); // deterministic key
  }

  loadConversation(userA: string, userB: string): void {
    const key = this.buildKey(userA, userB);

    if (this.messageCache.has(key)) {
      const msgs = this.messageCache.get(key)!;
      this.activeMessagesSubject.next(msgs);

      // ensure conversations list lastMessage is also updated
      const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
      if (lastMsg) {
        const updatedConvos = this._conversations$.value.map(c => {
          if (this.buildKey(userA, c.peerEmail) === key) {
            return {
              ...c,
              lastMessage: lastMsg.message,
              lastMessageTime: lastMsg.timestamp
            };
          }
          return c;
        });
        this._conversations$.next(updatedConvos);
      }
      return;
    }

    // 1. fetch messages
    const messages$ = this.authService.getPrivateChatHistory(userA, userB).pipe(
      take(1),
      map((messages: any[]) => messages.map((msg: any) => this.mapToChatMessage(msg, userA)))
    );

    // 2. fetch presence of peer (userB)
    const presence$ = this.authService.getUserPresence(userB).pipe(take(1));

    forkJoin([messages$, presence$]).subscribe({
      next: ([msgList, presence]) => {
        const lastMsg = msgList.length > 0 ? msgList[msgList.length - 1] : null;

        // Attach presence and last message to conversation object
        const updatedConvos = this._conversations$.value.map(c => {
          if (this.buildKey(userA, c.peerEmail) === key) {
            return {
              ...c,
              messages: msgList,
              lastMessage: lastMsg ? lastMsg.message : c.lastMessage,
              lastMessageTime: lastMsg ? lastMsg.timestamp : c.lastMessageTime,
              online: presence.status === 'ONLINE',
              lastSeen: presence?.since ? new Date(presence.since) : new Date()
            };
          }
          return c;
        });

        this._conversations$.next(updatedConvos);

        // Cache and emit active messages
        this.messageCache.set(key, msgList);
        this.activeMessagesSubject.next(msgList);
      },
      error: (err: any) => {
        console.error('Failed to load chat history or presence', err);
        this.activeMessagesSubject.next([]);
      }
    });
  }

  private mapToChatMessage(
    message: any,
    currentUser: string
  ): ChatMessage {
    const isMine = message.sender === currentUser;

    return {
      id: message.messageId,
      senderEmail: message.sender,
      senderName: isMine ? 'You' : message.sender, // improve later with profile service
      message: message.message,
      timestamp: message.timestamp ? new Date(message.timestamp) : new Date(),
      mine: isMine,
      status: this.mapStatus(message.status)
    };
  }

  private mapStatus(status: string): 'sent' | 'delivered' | 'read' {
    switch (status) {
      case 'SENT':
        return 'sent';
      case 'DELIVERED':
        return 'delivered';
      case 'READ':
        return 'read';
      default:
        console.warn('Unknown message status:', status);
        return 'sent'; // safe fallback
    }
  }

  currentUserEmail() {
    return this.authService.currentUser?.email;
  }

  saveAndOpenConversation(peerEmail: string, peerName: string): Observable<void> {
    const me = this.authService.currentUser;

    return this.authService.saveAndOpenConversation(peerEmail, peerName)
      .pipe(
        tap(() => this.openConversation(peerEmail, peerName)),
      );
  }

  /**
   * Fetch the user's conversation list from the backend on connect.
   * Each item is a peer email; we hydrate it into the Conversation shape
   * using local helpers for initials and avatar colour.
   *
   * GET /api/chat/conversations?user={email}
   */
  loadConversations(): void {
    this.authService.getConversations()
      .pipe(take(1))
      .subscribe({
        next: (peerEmails) => {
          const current = this._conversations$.value;

          const merged = peerEmails.map(peerEmail => {
            const existing = current.find(c => c.peerEmail === peerEmail);
            if (existing) return existing;

            const color = colorForEmail(peerEmail);

            return {
              peerEmail,
              peerName: peerEmail,
              peerInitials: initials(peerEmail),
              peerAvatarColor: color.bg,
              lastMessage: '',
              lastMessageTime: null,
              unreadCount: 0,
              online: false,
              messages: [],
              lastSeen: new Date()
            } satisfies Conversation;
          });

          this._conversations$.next(merged);
          this.recalcUnread(merged);
        },
        error: (err) =>
          console.error('[Chat] Failed to load conversations', err),
      });
  }

  ngOnDestroy(): void {
    this.disconnect();
  }
}

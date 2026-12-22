// ── WebSocket payloads ────────────────────────────────────────────────────────

/** Outgoing message — matches backend contract */
export interface SendMessagePayload {
  receiver: string;   // email of the recipient
  message: string;
}

export interface ChatAttachment {
  name: string;
  url: string;
  type: 'image' | 'file';
  size?: number;
}

/** Incoming message from the WebSocket */
export interface IncomingMessage {
  type: 'PRIVATE' | 'GROUP';
  from: string;
  to?: string;
  roomId?: string;
  content: string;
  sentAt: string;
  attachment?: ChatAttachment;
}

// ── UI models ─────────────────────────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  senderEmail: string;
  senderName: string;
  message: string;
  timestamp: Date;
  mine: boolean;        // true if sent by current user
  status: 'sent' | 'delivered' | 'read';
  attachment?: ChatAttachment;
}

export interface Conversation {
  peerEmail: string;
  peerName: string;
  peerInitials: string;
  peerAvatarColor: string;
  lastMessage: string;
  lastMessageTime: Date | null;
  unreadCount: number;
  online: boolean;
  messages: ChatMessage[];
  lastSeen: Date;
}

// ── WebSocket connection state ────────────────────────────────────────────────
export type WsStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

export interface UserPresence {
  username: string;
  status: 'ONLINE' | 'OFFLINE';
  at: string;
}

export type OutboundMessageType =
  | 'CHAT_MESSAGE'
  | 'NOTIFICATION'
  | 'PRESENCE_UPDATE'
  | 'PONG'
  | 'ERROR'
  | 'TYPING';

export interface TypingPayload {
  username: string;
  recipientUsername?: string;
  isTyping: boolean;
}

export interface WsEnvelope<T = any> {
  type: OutboundMessageType;
  payload: T;
}

export interface PresencePayload {
  username: string;
  status: 'ONLINE' | 'OFFLINE';
  at: string;
}




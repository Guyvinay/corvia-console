// ─── Notification Center Models ───────────────────────────────────────────────

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'PUSH';
export type NotificationStatus  = 'UNREAD' | 'READ' | 'ARCHIVED' | 'TASKS';
export type NotificationPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export type NotificationEventType =
  | 'AUTH_LOGIN'
  | 'AUTH_MFA_FAILED'
  | 'SECURITY_ALERT'
  | 'MEMBER_INVITED'
  | 'MEMBER_JOINED'
  | 'MEMBER_REMOVED'
  | 'ROLE_CHANGED'
  | 'SYSTEM_ANNOUNCEMENT'
  | 'SYSTEM'
  | 'CUSTOM'
  | 'NEW_MESSAGE'
  | 'MENTION';

export interface NotificationAction {
  label:   string;
  url:     string;
  primary: boolean;
}

export interface NotificationSender {
  id?:       string;
  name:      string;
  avatarUrl?: string;
  isSystem:  boolean;
}

export interface Notification {
  id:         string;
  tenantId?:  string;
  userId?:    string;
  recipientUserId?: string;

  eventType:  NotificationEventType;
  priority?:  NotificationPriority;
  status?:    NotificationStatus;

  title:      string;
  body:       string;
  richBody?:  string;          // optional HTML for expanded view
  link?:      string;
  entityId?:  string;
  entityType?: string;

  isRead?:    boolean;
  isArchived?: boolean;

  sender?:    NotificationSender;
  actions?:   NotificationAction[];

  metadata?:  Record<string, unknown>;

  readAt?:    string;
  archivedAt?: string;
  createdAt:  string;
}

export interface NotificationListResponse {
  notifications:       Notification[];
  totalElements:       number;
  unreadCount: number;
  currentPage:        number;
  size:        number;
}

export interface NotificationFilter {
  status?:    NotificationStatus | 'ALL';
  eventType?: NotificationEventType;
  priority?:  NotificationPriority;
  page?:      number;
  size?:      number;
}

// ── Preferences ───────────────────────────────────────────────────────────────

export interface NotificationPreference {
  eventType:  NotificationEventType;
  inApp:      boolean;
  email:      boolean;
  push:       boolean;
}

export interface NotificationPreferencesResponse {
  preferences: NotificationPreference[];
}

// ── Display helpers ───────────────────────────────────────────────────────────

export const NOTIFICATION_EVENT_META: Record<NotificationEventType, { label: string; icon: string; color: string; group: string }> = {
  // Auth & Security
  AUTH_LOGIN:             { label: 'Login Alert',        icon: 'login',                color: '#4338ca', group: 'Security' },
  AUTH_MFA_FAILED:        { label: 'MFA Failed',         icon: 'security',             color: '#dc2626', group: 'Security' },
  SECURITY_ALERT:         { label: 'Security Alert',     icon: 'gpp_bad',              color: '#dc2626', group: 'Security' },

  // Team
  MEMBER_INVITED:         { label: 'Member Invited',     icon: 'person_add',           color: '#0891b2', group: 'Team' },
  MEMBER_JOINED:          { label: 'Member Joined',      icon: 'how_to_reg',           color: '#059669', group: 'Team' },
  MEMBER_REMOVED:         { label: 'Member Removed',     icon: 'person_remove',        color: '#dc2626', group: 'Team' },
  ROLE_CHANGED:           { label: 'Role Changed',       icon: 'admin_panel_settings', color: '#d97706', group: 'Team' },

  // System
  SYSTEM_ANNOUNCEMENT:    { label: 'Announcement',       icon: 'campaign',             color: '#0284c7', group: 'System' },
  SYSTEM:                 { label: 'System Notice',      icon: 'info',                 color: '#475569', group: 'System' },
  CUSTOM:                 { label: 'Custom Alert',       icon: 'notifications',        color: '#64748b', group: 'System' },

  // Messages
  MENTION:                { label: 'Mention',            icon: 'alternate_email',      color: '#d97706', group: 'Messages' },
  NEW_MESSAGE:            { label: 'New Message',        icon: 'chat_bubble',          color: '#4338ca', group: 'Messages' },
};

export const PRIORITY_META: Record<NotificationPriority, { label: string; dotClass: string }> = {
  LOW:    { label: 'Low',    dotClass: 'pri--low'    },
  NORMAL: { label: 'Normal', dotClass: 'pri--normal' },
  HIGH:   { label: 'High',   dotClass: 'pri--high'   },
  URGENT: { label: 'Urgent', dotClass: 'pri--urgent' },
};

export type NotificationType =
  | 'NEW_MESSAGE'
  | 'NEW_GROUP_MESSAGE'
  | 'MENTION'
  | 'SYSTEM'
  | 'SYSTEM_ANNOUNCEMENT'
  | 'SECURITY_ALERT'
  | 'AI_HEALTH_ALERT'
  | string;

export interface AppNotification {
  notificationId: string;
  frameType?:     'NOTIFICATION';
  type:           NotificationType;
  title:          string;
  body:           string;
  actionUrl:      string | null;
  createdAt:      string;   // ISO string from backend
  read:           boolean;  // client-side only
  id?:            string | number;
  eventType?:     string;
}

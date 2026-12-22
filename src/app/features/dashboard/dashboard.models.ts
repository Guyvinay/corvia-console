// ─── Dashboard Models ─────────────────────────────────────────────────────────

export interface DashboardSummary {
  email:          EmailSummary;
  links:          LinksSummary;
  members:        MembersSummary;
}

export interface EmailSummary {
  totalSent:       number;
  sentToday:       number;
  openRate:        number;   // 0–100
  clickRate:       number;
  campaigns:       number;
  activeCampaigns: number;
}

export interface LinksSummary {
  totalLinks:  number;
  activeLinks: number;
  totalClicks: number;
  clicksToday: number;
  topLinks:    TopLink[];
}

export interface TopLink {
  id:       string;
  title:    string;
  shortUrl: string;
  clicks:   number;
}

export interface MembersSummary {
  total:        number;
  admins:       number;
  members:      number;
  viewers:      number;
  recentJoined: RecentMember[];
}

export interface RecentMember {
  id:         string;
  name:       string;
  email:      string;
  role:       string;
  joinedAt:   string;
  avatarUrl?: string;
}

export interface ActivityItem {
  id:        string;
  action:    string;
  category:  string;
  actor:     { name: string; isSystem: boolean };
  resource?: { type: string; label: string };
  createdAt: string;
  outcome:   'SUCCESS' | 'FAILURE';
}

// ─── Messages ─────────────────────────────────────────────────────────────────

export interface RecentMessage {
  id:          string;
  senderName:  string;
  senderEmail: string;
  preview:     string;   // first ~80 chars of last message
  isRead:      boolean;
  sentAt:      string;
}

// ─── Notifications ────────────────────────────────────────────────────────────

export interface RecentNotification {
  id:        string;
  title:     string;
  body:      string;
  eventType: string;
  status:    'UNREAD' | 'READ';
  createdAt: string;
}

// ─── Quick action ─────────────────────────────────────────────────────────────

export interface QuickAction {
  label:        string;
  desc:         string;
  icon:         string;
  color:        string;
  route:        string;
  queryParams?: Record<string, string>;
}
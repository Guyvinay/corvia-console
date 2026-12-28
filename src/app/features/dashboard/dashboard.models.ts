// ─── Dashboard Models ─────────────────────────────────────────────────────────

export type DashboardRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'USER';
export type DashboardRange = '24h' | '7d' | '30d' | '90d';
export type WidgetConfigSource = 'USER' | 'ROLE' | 'DEFAULT';

export interface DashboardConfigResponse {
  role: string;
  tenantSchema: string;
  source: WidgetConfigSource;
  roleCodes: string[];
  widgets: WidgetItemDto[];
  catalog: WidgetCatalogItemDto[];
}

export interface WidgetItemDto {
  widgetKey: string;
  title: string;
  description: string;
  category: string;
  enabled: boolean;
  sortOrder: number;
  colSpan: 1 | 2;
  rangeSensitive: boolean;
  settingsJson: string;
}

export interface WidgetCatalogItemDto {
  widgetKey: string;
  title: string;
  description: string;
  category: string;
  defaultColSpan: 1 | 2;
  rangeSensitive: boolean;
  allowedRoles: string[];
}

export interface WidgetPrefInput {
  widgetKey: string;
  enabled: boolean;
  sortOrder: number;
  colSpan: 1 | 2;
  settingsJson?: string;
}

export interface WidgetState<T = any> {
  loading: boolean;
  error: string | null;
  data: T | null;
}

export interface PagedTenantLeaderboard {
  items: TenantLeaderboardItem[];
  totalElements: number;
  page: number;
  size: number;
}

export interface MyStatsWidgetData {
  totalChats: number;
  chatsInRange: number;
  messagesSent: number;
  totalTokens: number;
  availableAgents: number;
  ragDocsAccessible: number;
  activitySeries: { label: string; count: number }[];
}

export interface AiDashboardSummary {
  role: DashboardRole;
  scopeTenant: string;
  range: DashboardRange;
  generatedAt: string;
  kpis: AiKpiSummary;
  timeSeries: TimeSeriesPoint[];
  sourceBreakdown: BreakdownItem[];
  modelBreakdown: ModelUsageItem[];
  topAgents: AgentPerformanceItem[];
  toolHealth: ToolHealthSummary;
  ragHealth: RagHealthSummary;
  availableTenants: TenantOption[];
  recentErrors: RecentErrorItem[];
}

export interface AiKpiSummary {
  totalTenants: number;
  activeTenants: number;
  activeAgents: number;
  publicEmbedAgents: number;
  totalApiKeys: number;
  totalRequests: number;
  requestsDeltaPct: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  tokensDeltaPct: number;
  estimatedTokensCount: number;
  avgLatencyMs: number;
  avgTtftMs: number;
  errorRatePct: number;
  toolCalls: number;
  toolCallsToday: number;
  toolErrors: number;
  mcpOnline: number;
  mcpTotal: number;
  externalConnections: number;
  externalToolsCount: number;
  ragCollections: number;
  ragDocsTotal: number;
  ragDocsIndexed: number;
  ragDocsPending: number;
  ragDocsFailed: number;
  ragChunksTotal: number;
}

export interface TimeSeriesPoint {
  bucket: string;
  label: string;
  requests: number;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  toolCalls: number;
  errors: number;
  avgLatencyMs: number;
}

export interface BreakdownItem {
  key: string;
  label: string;
  count: number;
  tokens: number;
  percentage: number;
}

export interface ModelUsageItem {
  provider: string;
  model: string;
  requests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  avgLatencyMs: number;
  errorRatePct: number;
  percentage: number;
}

export interface AgentPerformanceItem {
  agentId: string;
  slug: string;
  name: string;
  status: string;
  allowPublicEmbed: boolean;
  provider: string;
  model: string;
  primaryChannel: string;
  requests: number;
  conversations: number;
  totalTokens: number;
  avgLatencyMs: number;
  errorRatePct: number;
  lastActiveAt: string | null;
}

export interface ToolHealthSummary {
  mcpOnline: number;
  mcpTotal: number;
  mcpToolsDiscovered: number;
  externalConnections: number;
  externalConnectionsEnabled: number;
  externalToolsCount: number;
  totalCalls: number;
  callsToday: number;
  errorCount: number;
  errorRatePct: number;
  avgExecutionMs: number;
  mcpServers: McpServerHealth[];
  topTools: TopToolItem[];
}

export interface McpServerHealth {
  name: string;
  status: string;
  toolCount: number;
  errorMessage?: string;
}

export interface TopToolItem {
  toolName: string;
  serverName: string;
  source: string;
  calls: number;
  errors: number;
  successRatePct: number;
  avgMs: number;
}

export interface RagHealthSummary {
  collections: number;
  totalDocs: number;
  publishedDocs: number;
  indexedDocs: number;
  pendingDocs: number;
  failedDocs: number;
  totalChunks: number;
}

export interface TenantOption {
  tenantSchema: string;
  displayName: string;
  plan: string;
  active: boolean;
  platformTenant: boolean;
}

export interface RecentErrorItem {
  tenantSchema: string;
  source: string;
  agentName: string | null;
  model: string;
  errorCode: string | null;
  createdAt: string;
}

export interface TenantLeaderboardItem {
  tenantSchema: string;
  displayName: string;
  plan: string;
  active: boolean;
  platformTenant: boolean;
  agentCount: number;
  publicEmbedCount: number;
  requests: number;
  conversations: number;
  totalTokens: number;
  toolCalls: number;
  avgLatencyMs: number;
  errorRatePct: number;
  lastActiveAt: string | null;
}

export interface UserWorkspaceResponse {
  role: DashboardRole;
  myStats: {
    totalChats: number;
    chatsThisWeek: number;
    messagesSent: number;
    availableAgents: number;
    ragDocsAccessible: number;
  };
  availableAgents: {
    id: string;
    slug: string;
    name: string;
    description: string;
    provider: string;
    model: string;
    hasKnowledge: boolean;
    hasTools: boolean;
  }[];
  recentConversations: {
    id: string;
    title: string;
    mode: string;
    agentId: string | null;
    agentName: string | null;
    updatedAt: string | null;
  }[];
  activitySeries: { label: string; count: number }[];
}

// ─── Legacy / Secondary Channels Models ───────────────────────────────────────

export interface DashboardSummary {
  email: EmailSummary;
  links: LinksSummary;
  members: MembersSummary;
}

export interface EmailSummary {
  totalSent: number;
  sentToday: number;
  openRate: number;
  clickRate: number;
  campaigns: number;
  activeCampaigns: number;
}

export interface LinksSummary {
  totalLinks: number;
  activeLinks: number;
  totalClicks: number;
  clicksToday: number;
  topLinks: TopLink[];
}

export interface TopLink {
  id: string;
  title: string;
  shortUrl: string;
  clicks: number;
}

export interface MembersSummary {
  total: number;
  admins: number;
  members: number;
  viewers: number;
  recentJoined: RecentMember[];
}

export interface RecentMember {
  id: string;
  name: string;
  email: string;
  role: string;
  joinedAt: string;
  avatarUrl?: string;
}

export interface RecentMessage {
  id: string;
  senderName: string;
  senderEmail: string;
  preview: string;
  isRead: boolean;
  sentAt: string;
}

export interface RecentNotification {
  id: string;
  title: string;
  body: string;
  eventType: string;
  status: 'UNREAD' | 'READ';
  createdAt: string;
}

export interface QuickAction {
  label: string;
  desc: string;
  icon: string;
  color: string;
  route: string;
  queryParams?: Record<string, string>;
}

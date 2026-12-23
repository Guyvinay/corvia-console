// ── Chat request/response ──────────────────────────────────────────────────

export type AiChatMode = 'ASSISTANT' | 'KNOWLEDGE_QA' | 'GENERAL_CHAT';

export interface AiModelOption {
  id: string;
  name: string;
  provider: 'ollama' | 'openai' | 'gemini' | 'anthropic';
  local: boolean;
  available: boolean;
  default?: boolean;
  fallback?: boolean;
  badge?: string;
  description?: string;
}

export interface AiChatRequest {
  conversationId?: string;
  message: string;
  mode: AiChatMode;
  collectionIds?: string[];
  documentIds?: string[];
  model?: string;
  provider?: string;
  agentId?: string;
}

export interface Citation {
  index: number;
  documentId: string;
  collectionId?: string;
  title: string;
  filename: string;
  pageNumber?: number;
  sectionTitle?: string;
  snippet: string;
  score: number;
}

export interface AiChatResponse {
  conversationId: string;
  type: AiEventType;
  content?: string;
  citations?: Citation[];
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export type AiEventType =
  | 'CONVERSATION_CREATED'
  | 'TOKEN'
  | 'TOOL_STARTED'
  | 'TOOL_COMPLETED'
  | 'CITATIONS'
  | 'DONE'
  | 'ERROR';

// ── Conversation history ───────────────────────────────────────────────────

export interface AiConversation {
  id: string;
  title: string;
  workspaceId: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  mode?: AiChatMode;
  scopeConfig?: string;
}

export interface AiMessage {
  id: string;
  conversationId: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  citations?: string; // JSON array of Citation
  createdAt: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

// ── UI-only chat message (rendered in the thread) ─────────────────────────

export interface AiUiMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  streaming: boolean;
  timestamp: Date;
  toolCalls?: ToolCallIndicator[];
  citations?: Citation[];
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface ToolCallIndicator {
  toolName: string;
  status: 'running' | 'done' | 'failed';
  label: string;
  server?: string;
  detail?: string;
  durationMs?: number;
}

// ── Semantic search ────────────────────────────────────────────────────────

export interface SearchResult {
  entityType: 'BLOG_POST' | 'RECORD' | 'AUDIT_LOG' | 'DOCUMENT' | string;
  entityId: string;
  collectionId?: string;
  title: string;
  chunkText: string;
  metadata: string;
  similarity: number;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
  searchTimeMs: number;
}

// ── Enterprise Knowledge Base (RBAC) ───────────────────────────────────────

export type KbVisibility     = 'PRIVATE' | 'RESTRICTED' | 'TENANT_PUBLIC';
export type KbDocumentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type EmbedStatus      = 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';

export interface KbCollection {
  id: string;
  name: string;
  description?: string;
  icon: string;
  color: string;
  visibility: KbVisibility;
  allowedRoles: string[];
  allowedGroups: string[];
  allowedUsers: string[];
  ownerId: string;
  documentCount: number;
  canManage: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KbCollectionRequest {
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  visibility: KbVisibility;
  allowedRoles?: string[];
  allowedGroups?: string[];
  allowedUsers?: string[];
}

export interface KbDocument {
  id: string;
  collectionId?: string;
  collectionName?: string;
  title: string;
  originalFilename: string;
  mimeType?: string;
  fileSizeBytes?: number;
  pageCount?: number;
  chunkCount?: number;
  totalChunks?: number;
  embedProgress?: number;
  status: KbDocumentStatus;
  embedStatus: EmbedStatus;
  embedError?: string;
  inheritCollectionAcl: boolean;
  visibility: KbVisibility;
  allowedRoles: string[];
  allowedGroups: string[];
  allowedUsers: string[];
  tags: string[];
  uploadedBy: string;
  canManage: boolean;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateKbDocumentRequest {
  title?: string;
  collectionId?: string;
  status?: KbDocumentStatus;
  inheritCollectionAcl?: boolean;
  visibility?: KbVisibility;
  allowedRoles?: string[];
  allowedGroups?: string[];
  allowedUsers?: string[];
  tags?: string[];
}

export interface KbChunk {
  id: string;
  documentId: string;
  chunkIndex: number;
  chunkText: string;
  pageNumber?: number;
  sectionTitle?: string;
  edited: boolean;
  editedBy?: string;
  score?: number;
  updatedAt?: string;
}

export interface ChunkPageResponse {
  chunks: KbChunk[];
  totalChunks: number;
  page: number;
  size: number;
  searchMode: boolean;
}

export interface UpdateChunkRequest {
  chunkText: string;
  sectionTitle?: string;
}

// ── Tool label map (shown in UI during agent loop) ─────────────────────────
export const TOOL_LABELS: Record<string, string> = {
  searchKnowledgeBase:       'Searching Knowledge Base…',
  get_record_stats:          'Checking record stats…',
  get_forms_list:            'Loading forms…',
  get_recent_audit_activity: 'Reading audit logs…',
  get_workflow_status:       'Checking workflows…',
  get_workspace_members:     'Loading members…',
  search_records:            'Searching records…',
  search_users:              'Searching users…',
  get_user_details:          'Fetching user details…',
  create_user:               'Creating user account…',
  update_user:               'Updating user details…',
  delete_user:               'Deleting user…',
  get_roles:                 'Loading workspace roles…',
  get_role_details:          'Fetching role details…',
  create_role:               'Creating new role…',
  get_user_roles:            'Checking user roles…',
  assign_role:               'Assigning role to user…',
  remove_role:               'Removing user role…',
  get_user_groups:           'Loading user groups…',
  get_group_details:         'Fetching group members…',
  create_user_group:         'Creating user group…',
  sync_group_members:        'Updating group members…',
  get_security_settings:     'Checking security settings…',
  get_tenant_details:        'Loading organization profile…',
  get_users:                 'Querying users…',
  search:                    'Searching records…',
  dropdown:                  'Loading options…',
  getAllUsers:               'Loading workspace members…',
  searchUsers:               'Searching users…',
  getUserById:               'Fetching user profile…',
  createUser:                'Creating user…',
  updateUser:                'Updating user profile…',
  deleteUser:                'Deleting user profile…',
  getAllRoles:               'Loading workspace roles…',
  getRoleById:               'Fetching role details…',
  createRole:                'Creating custom role…',
  getUserRoles:              'Checking user roles…',
  assignRoleToUser:          'Assigning role to user…',
  removeRoleFromUser:        'Removing role from user…',
  getAllGroups:              'Loading user groups…',
  getUserGroupById:          'Fetching group details…',
  getTenantDetails:          'Fetching organization info…',
  getSecuritySettings:       'Checking security settings…',
  readMcpResource:           'Reading live microservice resource…',
  sendNotification:          'Sending notification…',
  getUserNotifications:      'Loading user notifications…',
  getUnreadNotificationCount:'Checking unread notifications…',
  markNotificationAsRead:    'Marking notification as read…',
  getNotificationPreferences:'Loading notification settings…',
  createForm:                'Creating form…',
  getFormById:               'Loading form details…',
  listForms:                 'Listing workspace forms…',
  createSpace:               'Creating space…',
  getSpaceById:              'Loading space details…',
  listSpaces:                'Listing workspace spaces…',
  submitRecord:              'Submitting form record…',
  getFormRecords:            'Loading form records…',
  getRecordById:             'Fetching record details…',
  createShortUrl:            'Shortening URL…',
  listShortenedUrls:         'Loading shortened URLs…',
  getUrlShortenerStats:      'Loading URL analytics…',
  getShortUrlById:           'Fetching short URL details…',
};

// ── MCP Status models ──────────────────────────────────────────────────────

export interface McpToolSummary {
  name: string;
  description: string;
}

export interface McpServerStatus {
  name: string;
  url: string;
  status: 'CONNECTED' | 'ERROR' | 'DISABLED' | string;
  errorMessage?: string;
  toolCount: number;
  tools: McpToolSummary[];
}

export interface McpStatusResponse {
  totalConfiguredServers: number;
  connectedServers: number;
  totalDiscoveredTools: number;
  servers: McpServerStatus[];
}

export interface McpResourceItem {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
}

export interface AiToolAuditLogItem {
  id: string;
  conversationId?: string;
  userId?: string;
  tenantId?: string;
  serverName: string;
  toolName: string;
  toolType: 'TOOL' | 'RESOURCE' | string;
  executionTimeMs: number;
  status: 'SUCCESS' | 'FAILED' | string;
  errorMessage?: string;
  createdAt: string;
}

export interface AuditLogPage {
  content: AiToolAuditLogItem[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

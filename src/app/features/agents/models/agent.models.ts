export interface WidgetConfig {
  title: string;
  subtitle: string;
  primaryColor: string;
  greeting: string;
  placeholder: string;
  position: 'bottom-right' | 'bottom-left';
  showCitations: boolean;
}

export interface AgentDto {
  id: string;
  slug: string;
  name: string;
  description?: string;
  systemPrompt: string;
  provider: string;
  model?: string;
  temperature: number;
  collectionIds: string[];
  allowedTools: string[];
  allowPublicEmbed: boolean;
  allowedOrigins: string[];
  widgetConfig: WidgetConfig;
  status: 'ACTIVE' | 'PAUSED' | string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  activeKeyCount: number;
  conversationCount: number;
}

export interface CreateAgentRequest {
  name: string;
  slug?: string;
  description?: string;
  systemPrompt: string;
  provider: string;
  model?: string;
  temperature: number;
  collectionIds: string[];
  allowedTools: string[];
  allowPublicEmbed: boolean;
  allowedOrigins: string[];
  widgetConfig: WidgetConfig;
}

export interface UpdateAgentRequest extends Partial<CreateAgentRequest> {
  status?: 'ACTIVE' | 'PAUSED';
}

export interface AgentApiKeyDto {
  id: string;
  name: string;
  keyPrefix: string;
  keyType: 'PUBLISHABLE' | 'SECRET' | string;
  enabled: boolean;
  rateLimitPerMin: number;
  lastUsedAt?: string;
  expiresAt?: string;
  createdAt: string;
}

export interface CreateAgentKeyRequest {
  name?: string;
  keyType: 'PUBLISHABLE' | 'SECRET';
  rateLimitPerMin?: number;
}

export interface GeneratedAgentKeyResponse {
  key: AgentApiKeyDto;
  rawKey: string;
}

export interface AgentToolOption {
  name: string;
  serverKey: string;
  serverName: string;
  description?: string;
  sourceType?: 'MCP' | 'OPENAPI' | 'CUSTOM_HTTP' | string;
  riskLevel?: 'READ' | 'WRITE' | 'CRITICAL' | string;
  allowPublicInvoke?: boolean;
}

export interface AgentConversationSummary {
  id: string;
  title: string;
  source: 'CONSOLE' | 'WIDGET' | 'API' | string;
  externalSessionId?: string;
  messageCount: number;
  totalTokens: number;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_WIDGET_CONFIG: WidgetConfig = {
  title: 'AI Assistant',
  subtitle: 'Powered by Corvia',
  primaryColor: '#4338ca',
  greeting: 'Hi! How can I help you today?',
  placeholder: 'Ask a question...',
  position: 'bottom-right',
  showCitations: false,
};

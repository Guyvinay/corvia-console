export type ToolAuthMode =
  | 'PASS_THROUGH'
  | 'API_KEY'
  | 'BEARER_STATIC'
  | 'OAUTH2_CLIENT_CREDENTIALS'
  | 'NONE';

export type ToolRiskLevel = 'READ' | 'WRITE' | 'CRITICAL';

export interface ToolAuthConfig {
  headerName?: string;
  apiKey?: string;
  bearerToken?: string;
  tokenUrl?: string;
  clientId?: string;
  clientSecret?: string;
  scope?: string;
}

export interface ExternalToolDto {
  id: string;
  connectionId: string;
  connectionName?: string;
  toolName: string;
  displayName?: string;
  description: string;
  httpMethod: string;
  pathTemplate: string;
  inputSchema: string;
  parameterLocations: string;
  riskLevel: ToolRiskLevel | string;
  allowPublicInvoke: boolean;
  enabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExternalToolConnectionDto {
  id: string;
  connectionKey: string;
  name: string;
  description?: string;
  sourceType: 'OPENAPI' | 'CUSTOM_HTTP' | string;
  baseUrl: string;
  specUrl?: string;
  authMode: ToolAuthMode | string;
  hasSecretConfigured: boolean;
  authSummary: string;
  timeoutMs: number;
  maxResponseBytes: number;
  enabled: boolean;
  toolCount: number;
  activeToolCount: number;
  tools: ExternalToolDto[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateToolConnectionRequest {
  name: string;
  connectionKey?: string;
  description?: string;
  sourceType: 'OPENAPI' | 'CUSTOM_HTTP';
  baseUrl: string;
  specUrl?: string;
  authMode: ToolAuthMode;
  authConfig?: ToolAuthConfig;
  timeoutMs?: number;
  maxResponseBytes?: number;
}

export interface CandidateToolDto {
  toolName: string;
  displayName: string;
  description: string;
  httpMethod: string;
  pathTemplate: string;
  tag: string;
  inputSchema: string;
  parameterLocations: string;
  riskLevel: ToolRiskLevel;
  selected?: boolean;
  allowPublicInvoke?: boolean;
}

export interface OpenApiPreviewResponse {
  title: string;
  version: string;
  detectedBaseUrl: string;
  totalEndpoints: number;
  tools: CandidateToolDto[];
}

export interface SaveExternalToolRequest {
  toolName: string;
  displayName?: string;
  description: string;
  httpMethod: string;
  pathTemplate: string;
  inputSchema?: string;
  parameterLocations?: string;
  riskLevel?: ToolRiskLevel | string;
  allowPublicInvoke?: boolean;
  enabled?: boolean;
}

export interface ToolTestResponse {
  success: boolean;
  httpStatus?: number;
  latencyMs: number;
  resolvedUrl?: string;
  httpMethod?: string;
  responseBody?: string;
  truncated?: boolean;
  errorMessage?: string;
}

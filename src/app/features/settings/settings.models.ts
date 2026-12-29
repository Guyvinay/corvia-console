// ─── Profile ─────────────────────────────────────────────────────────────────

export interface RoleInfoDTO {
  roleId: string;
  roleCode?: string;
  roleName: string;
  description?: string;
  isActive?: boolean;
  isAdmin?: boolean;
  systemRole?: boolean;
  tenantId?: string;
}

export interface TenantInfoDTO {
  tenantId: string;
  tenantName: string;
  tenantActive?: boolean;
  adminEmail?: string;
  adminName?: string;
  adminPhone?: string;
  plan?: string;
  maxMembers?: number;
  maxStorageMb?: number;
  ssoEnabled?: boolean;
  webhooksEnabled?: boolean;
  auditLogsEnabled?: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
  tenantId?: string;
  tenantName?: string;
  roleNames?: string[];
  roleIds?: string[];
  tenant?: TenantInfoDTO;
  roles?: RoleInfoDTO[];
  isActive?: boolean;
  createdAt?: number | string;
  updatedAt?: number | string;
}

export interface UpdateProfileRequest {
  firstName: string;
  lastName: string;
  displayName: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// ─── Tenant / Workspace ───────────────────────────────────────────────────────

export interface Tenant {
  tenantId: string;
  tenantName: string;
  slug: string;
  website?: string;
  plan: 'FREE' | 'PRO' | 'ENTERPRISE';
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateTenantRequest {
  name: string;
  slug: string;
  website?: string;
}

// ─── Members ─────────────────────────────────────────────────────────────────

export type MemberRole = 'ADMIN' | 'MEMBER' | 'VIEWER';
export type MemberStatus = 'ACTIVE' | 'PENDING' | 'INACTIVE';

export interface TenantMember {
  id: string;
  userId?: string;
  name: string;
  email: string;
  roles?: string[];
  status?: MemberStatus;
  isActive?: boolean;
  avatarUrl?: string;
  joinedAt?: string;
}

export interface InviteMemberRequest {
  email: string;
  role: MemberRole;
}

export interface UpdateMemberRoleRequest {
  role: MemberRole;
}

// ─── Roles & Permissions ─────────────────────────────────────────────────────

export interface Role {
  id: string;
  roleId?: string;
  roleCode?: string;
  name: string;
  description: string;
  isSystem: boolean;
  systemRole?: boolean;
  memberCount: number;
  permissions: string[];
  createdAt: string;
}

export interface CreateRoleRequest {
  roleCode?: string;
  name: string;
  description: string;
}

export interface UpdateRolePermissionsRequest {
  permissions: string[];
}

// ─── Security / Sessions ─────────────────────────────────────────────────────

export interface ActiveSession {
  sessionId?: string;
  jti: string;
  deviceName: string;
  userAgent?: string;
  ipAddress: string;
  createdAt: number | string;
  lastActiveAt: number | string;
  expiresAt?: number | string;
  currentSession: boolean;
}

export interface TwoFactorStatus {
  enabled: boolean;
  enrolledAt?: string;
}

// ─── Shared API wrapper ───────────────────────────────────────────────────────

export interface SettingsApiResponse<T> {
  data: T;
  success: boolean;
  message?: string;
}


// ─── Tenant management (SUPER_ADMIN only) ─────────────────────────────────────

export type TenantStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'INACTIVE';
export type TenantPlan   = 'FREE' | 'PRO' | 'ENTERPRISE';

export interface TenantSummary {
  tenantId:          string;
  tenantName:        string;
  tenantActive:      boolean;
  createdAt:         number | string;
  updatedAt?:        number | string;
  adminEmail?:       string;
  adminName?:        string;
  adminPhone?:       string;
  plan?:             TenantPlan | string;
  maxMembers?:       number;
  maxStorageMb?:     number;
  ssoEnabled?:       boolean;
  webhooksEnabled?:  boolean;
  auditLogsEnabled?: boolean;
  status?:           TenantStatus;
}

export interface TenantDetail extends TenantSummary {
  description?: string;
}

export interface TenantOverview {
  tenantId: string;
  tenantName: string;
  schemaName: string;
  plan: string;
  active: boolean;
  platformTenant: boolean;
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  maxMembers: number;
  maxStorageMb: number;
  rolesCount: number;
  groupsCount: number;
  activeSessions: number;
  lastSessionActivityAt: number;
  ssoEnabled: boolean;
  webhooksEnabled: boolean;
  auditLogsEnabled: boolean;
}

export interface SetupTenantRequest {
  name: string;
  adminEmail: string;
  adminPassword: string;
  tenantName: string;
}

export interface TenantUsage {
  dbStorageMb:     number;
  dbStorageLimitMb: number;
  spacesCount:     number;
  formsCount:      number;
  recordsCount:    number;
  activeUsers:     number;
  apiCallsToday:   number;
}

export interface TenantRegistrationRequest {
  organizationName: string;
  slug:             string;
  contactName:      string;
  contactEmail:     string;
  contactPhone?:    string;
  website?:         string;
  plan?:            string;
  description?:     string;
}

export interface ApproveTenantRequest {
  adminEmail:    string;
  adminName:     string;
  adminPassword: string;
}


// ─── MFA / Security Models ─────────────────────────────────────────────────

export type MfaMethodType =
  | 'TOTP'               // Authenticator app (Google Authenticator, Authy)
  | 'EMAIL_OTP'          // OTP sent to registered email
  | 'SMS_OTP'            // OTP sent to phone number
  | 'SECURITY_QUESTIONS' // Knowledge-based questions
  | 'HARDWARE_KEY';      // Future: WebAuthn / FIDO2

export type MfaEnforcement = 'DISABLED' | 'OPTIONAL' | 'REQUIRED';

export interface MfaMethod {
  id: string;
  type: MfaMethodType;
  enforcement: MfaEnforcement;
  order: number;
  enrolledAt: string;
  lastUsedAt?: string;
  // Type-specific metadata
  meta: {
    // TOTP
    deviceName?: string;
    // EMAIL_OTP
    maskedEmail?: string;
    // SMS_OTP
    maskedPhone?: string;
    // SECURITY_QUESTIONS
    questionCount?: number;
  };
}

export interface MfaPolicy {
  requireAny: boolean;          // at least one MFA required at login
  methods: MfaMethod[];
}

// TOTP setup flow
export interface TotpSetupResponse {
  secret: string;
  qrCodeUri: string;            // otpauth://totp/... — render as QR
  qrCodeImageBase64?: string;   // backend can optionally send pre-rendered image
}

export interface TotpVerifyRequest {
  code: string;
  deviceName: string;
}

// Email OTP
export interface EmailOtpEnrollRequest {
  email: string;
}
export interface EmailOtpVerifyRequest {
  code: string;
}

// SMS OTP
export interface SmsOtpEnrollRequest {
  phoneNumber: string;
  countryCode: string;
}
export interface SmsOtpVerifyRequest {
  code: string;
}

// Security questions
export interface SecurityQuestion {
  id: string;
  question: string;
}
export interface SecurityQuestionAnswer {
  questionId: string;
  answer: string;
}
export interface SecurityQuestionsEnrollRequest {
  answers: SecurityQuestionAnswer[];
}

// ─── SAML / SSO Models ────────────────────────────────────────────────────────

export type SamlStatus = 'NOT_CONFIGURED' | 'PENDING_VERIFICATION' | 'ACTIVE' | 'ERROR';

export interface SamlConfiguration {
  id: string;
  tenantId: string;
  status: SamlStatus;
  // Identity Provider settings (filled by the tenant admin)
  idpEntityId: string;
  idpSsoUrl: string;
  idpX509Certificate: string;
  // Service Provider settings (generated by Corvia — read-only)
  spEntityId: string;
  spAcsUrl: string;
  spMetadataUrl: string;
  // Attribute mapping
  attributeMapping: {
    email: string;
    firstName: string;
    lastName: string;
    role?: string;
  };
  // Options
  forceAuthn: boolean;
  signRequests: boolean;
  allowUnsolicitedResponse: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertSamlRequest {
  idpEntityId: string;
  idpSsoUrl: string;
  idpX509Certificate: string;
  attributeMapping: {
    email: string;
    firstName: string;
    lastName: string;
    role?: string;
  };
  forceAuthn: boolean;
  signRequests: boolean;
}



// ─── Email Provider / Notifications ──────────────────────────────────────────

export type EmailProviderType = 'SMTP' | 'GMAIL' | 'AWS_SES';

export type EmailProviderStatus = 'ACTIVE' | 'INACTIVE' | 'ERROR';

export interface EmailProviderConfig {
  id: string;
  tenantId: string;
  name: string;
  type: EmailProviderType;
  isDefault: boolean;
  status: EmailProviderStatus;
  host: string;
  port: number;
  username: string;
  fromAddress: string;
  fromName?: string;
  auth: boolean;
  startTls: boolean;
  startTlsRequired: boolean;
  connectionTimeout: number;
  timeout: number;
  writeTimeout: number;
  poolEnabled: boolean;
  poolSize: number;
  createdAt: string;
  updatedAt: string;
  lastTestedAt?: string;
}

export interface CreateEmailProviderRequest {
  name: string;
  type: EmailProviderType;
  host: string;
  port: number;
  username: string;
  password: string;
  fromAddress: string;
  fromName?: string;
  auth: boolean;
  startTls: boolean;
  startTlsRequired: boolean;
  connectionTimeout: number;
  timeout: number;
  writeTimeout: number;
  poolEnabled: boolean;
  poolSize: number;
  tenantId: string;
}

export type UpdateEmailProviderRequest = Partial<CreateEmailProviderRequest>;

export interface TestEmailRequest {
  toAddress: string;
}

export interface TestEmailResponse {
  success: boolean;
  message: string;
  durationMs?: number;
}

export interface EmailDeliveryLog {
  id: string;
  eventId?: string;
  tenantId?: string;
  recipient: string;
  fromAddress?: string;
  subject?: string;
  category?: string;
  priority?: string;
  status: 'SENT' | 'FAILED' | string;
  errorCode?: string;
  errorMessage?: string;
  latencyMs?: number;
  smtpMessageId?: string;
  traceId?: string;
  createdAt: string;
}

export interface EmailProviderHealth {
  configured: boolean;
  scope: 'TENANT' | 'PUBLIC_FALLBACK' | 'NONE';
  tenantId?: string;
}

export interface EmailProviderPreset {
  type: EmailProviderType;
  label: string;
  icon: string;
  defaults: {
    host: string;
    port: number;
    auth: boolean;
    startTls: boolean;
    startTlsRequired: boolean;
    connectionTimeout: number;
    timeout: number;
    writeTimeout: number;
    poolEnabled: boolean;
    poolSize: number;
  };
}

// ─── User Groups ────────────────────────────────────────────────────────────

export interface GroupMemberSummary {
  id: string;
  name: string;
  email: string;
}

export interface UserGroup {
  id: string;
  tenantId: string;
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  memberUserIds: string[];
  memberDetails?: GroupMemberSummary[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateUserGroupRequest {
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  memberUserIds?: string[];
}

// ─── MCP Server Registry ──────────────────────────────────────────────────────

export interface McpToolSummary {
  name: string;
  description: string;
}

export interface McpServerRegistration {
  id: string;
  serverKey: string;
  name: string;
  baseUrl: string;
  mcpEndpoint: string;
  fullUrl: string;
  transportType: string;
  enabled: boolean;
  requiresAuth: boolean;
  description?: string;
  createdAt: string;
  updatedAt: string;
  status: 'CONNECTED' | 'DISABLED' | 'ERROR' | 'NOT_CONNECTED';
  errorMessage?: string;
  toolCount: number;
  resourceCount: number;
  discoveredTools?: McpToolSummary[];
}

export interface CreateMcpServerRequest {
  serverKey: string;
  name: string;
  baseUrl: string;
  mcpEndpoint?: string;
  transportType?: string;
  enabled?: boolean;
  requiresAuth?: boolean;
  description?: string;
}

export interface UpdateMcpServerRequest {
  name: string;
  baseUrl: string;
  mcpEndpoint?: string;
  enabled?: boolean;
  requiresAuth?: boolean;
  description?: string;
}

export interface TestConnectionRequest {
  baseUrl: string;
  mcpEndpoint?: string;
  requiresAuth?: boolean;
}

export interface TestConnectionResponse {
  success: boolean;
  message: string;
  fullUrl: string;
  toolCount: number;
  resourceCount: number;
  tools?: McpToolSummary[];
  latencyMs: number;
}



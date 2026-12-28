export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: AuthUser;
}

export interface AuthUser {
  id: number | string;
  email: string;
  name: string;
  avatarUrl?: string;
  role?: 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'ADMIN' | 'MEMBER' | 'VIEWER' | 'USER';
  roleCode?: 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'USER' | string;
  admin?: boolean;
  superAdmin?: boolean;
  active: boolean;
  createdAt: number;
  updatedAt: number;
  roles: UserRole[];
  tenant: UserTenant;
}

export interface UserRole {
  roleId: string;
  roleCode?: string;
  roleName: string;
  description: string;
  active: boolean;
  admin: boolean;
  systemRole?: boolean;
  tenantId: string;
}

export interface UserTenant {
  tenantId: string;
  tenantName: string;
  adminEmail: string;
  adminName: string;
  adminPhone: string;
  auditLogsEnabled: boolean;
  maxMembers: number;
  maxStorageMb: number;
  plan: string;
  ssoEnabled: boolean;
  tenantActive: boolean;
  webhooksEnabled: boolean;
}

export interface OAuthProvider {
  id: 'google' | 'github';
  label: string;
  authUrl: string;
}

// ─── Tenant request (from login page or settings) ─────────────────────────────
export interface TenantRegistrationRequest {
  id:                 number;
  organizationName:   string;
  slug:               string;
  contactName:        string;
  contactEmail:       string;
  contactPhone?:      string;
  website?:           string;
  plan:               'FREE' | 'PRO' | 'ENTERPRISE';
  description?:       string;
  status:             'PENDING' | 'APPROVED' | 'REJECTED';
  requestedAt:        number;
  reviewedAt?:        number;
  reviewedBy?:        string;
  provisioningStatus: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  provisioningError?: string;
}





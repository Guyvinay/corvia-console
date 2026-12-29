import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  UserProfile, UpdateProfileRequest, ChangePasswordRequest,
  Tenant, UpdateTenantRequest,
  TenantMember, InviteMemberRequest, UpdateMemberRoleRequest,
  Role, CreateRoleRequest, UpdateRolePermissionsRequest,
  ActiveSession, TwoFactorStatus,
  SettingsApiResponse,
  EmailProviderConfig,
  CreateEmailProviderRequest,
  UpdateEmailProviderRequest,
  TestEmailRequest,
  TestEmailResponse,
  EmailDeliveryLog,
  EmailProviderHealth,
  UserGroup,
  CreateUserGroupRequest,
} from '../settings.models';
import { TenantRegistrationRequest } from '../../../core/models/auth.models';

export interface PrivilegeDTO {
  privilege: string;
  description: string;
  area: string;
  actions: ActionDTO[];
}

export interface ActionDTO {
  action: string;
  description: string;
}

export interface UserPrivilegeDTO {
  id: string; // UUID from backend
  privilege: string;
  action: string;
  area: string;
}

export interface PrivilegeAssignmentRequest {
  privilege: string;
  action: string;
  area: string;
  // assignedBy: string;
}

export interface BulkPrivilegeUpdateRequest {
  roleId: string;
  toAssign: PrivilegeAssignmentRequest[];
  toRemove: string[]; // UUIDs
}

@Injectable({ providedIn: 'root' })
export class SettingsService {

  private readonly auth = `${environment.authUrl}/api/auth`;
  private readonly auth2Fa = `${environment.authUrl}/api/2fa`;
  private readonly mgmt = `${environment.authUrl}/api/management`;
  private readonly authUsersUlr = `${environment.authUrl}/api/v1.0/users`;
  private readonly roleBaseUrl = `${environment.authUrl}/api/roles`;
  private readonly tenantBaseUrl = `${environment.authUrl}/api/v1.0/tenants`;
  private readonly tenantRequestUrl = `${environment.authUrl}/api/v1.0/tenant-registration-requests`;
  private base = `${environment.authUrl}/api/roles`;
  private readonly emailBaseUrl = `${environment.emailUrl}/api/v1/email-providers`;
  private readonly userGroupsUrl = `${environment.authUrl}/api/v1.0/user-groups`;

  constructor(private http: HttpClient) { }

  // ── Profile ─────────────────────────────────────────────────────────────
  getProfile(): Observable<UserProfile> {
    return this.http.get<UserProfile>(`${this.auth}/me`);
  }

  updateProfile(payload: UpdateProfileRequest): Observable<UserProfile> {
    return this.http.patch<UserProfile>(`${this.auth}/me`, payload);
  }

  changePassword(payload: ChangePasswordRequest): Observable<void> {
    return this.http.post<void>(`${this.auth}/me/change-password`, payload);
  }

  uploadAvatar(file: File): Observable<{ avatarUrl: string }> {
    const form = new FormData();
    form.append('avatar', file);
    return this.http.post<{ avatarUrl: string }>(`${this.auth}/me/avatar`, form);
  }

  removeAvatar(): Observable<void> {
    return this.http.delete<void>(`${this.auth}/me/avatar`);
  }

  // ── Security / Sessions ─────────────────────────────────────────────────
  getTwoFactorStatus(): Observable<TwoFactorStatus> {
    return this.http.get<TwoFactorStatus>(`${this.auth2Fa}`);
  }

  enableTwoFactor(): Observable<{ qrCode: string; secret: string }> {
    return this.http.post<{ qrCode: string; secret: string }>(`${this.auth2Fa}/enable`, {});
  }

  disableTwoFactor(password: string): Observable<void> {
    return this.http.post<void>(`${this.auth2Fa}/disable`, { password });
  }

  getSessions(): Observable<ActiveSession[]> {
    return this.http.get<ActiveSession[]>(`${this.auth}/me/sessions`);
  }

  revokeSession(sessionId: string): Observable<void> {
    return this.http.delete<void>(`${this.auth}/me/sessions/${sessionId}`);
  }

  revokeAllOtherSessions(): Observable<void> {
    return this.http.delete<void>(`${this.auth}/me/sessions/others`);
  }

  // ── Workspace / Tenant ──────────────────────────────────────────────────
  getTenant(tenantId: string): Observable<Tenant> {
    return this.http.get<Tenant>(`${this.tenantBaseUrl}/${tenantId}`);
  }

  // ── Members ─────────────────────────────────────────────────────────────
  getMembers(tenantId?: string): Observable<TenantMember[]> {
    const params = tenantId ? { tenantId } : undefined;
    return this.http.get<TenantMember[]>(`${this.authUsersUlr}`, { params });
  }

  getMembersPaged(opts: {
    tenantId?: string;
    search?: string;
    active?: boolean | null;
    page?: number;
    size?: number;
  } = {}): Observable<{
    content: TenantMember[];
    totalElements: number;
    totalPages: number;
    number: number;
    size: number;
  }> {
    const params: Record<string, string> = {
      page: String(opts.page ?? 0),
      size: String(opts.size ?? 20),
    };
    if (opts.tenantId) params['tenantId'] = opts.tenantId;
    if (opts.search && opts.search.trim()) params['search'] = opts.search.trim();
    if (opts.active === true || opts.active === false) params['active'] = String(opts.active);
    return this.http.get<any>(`${this.authUsersUlr}/paged`, { params });
  }

  searchUsers(query: string): Observable<TenantMember[]> {
    return this.http.get<any>(`${this.authUsersUlr}/search?query=${encodeURIComponent(query)}`);
  }

  inviteMember(payload: InviteMemberRequest): Observable<TenantMember> {
    return this.http.post<TenantMember>(`${this.mgmt}/members/invite`, payload);
  }

  createUser(payload: {
    email: string;
    password: string;
    name: string;
    isActive: boolean;
    tenantId?: string;
    roles: string[]
  }) {
    return this.http.post<any>(this.authUsersUlr, payload);
  }

  createPublicUser(payload: {
    email: string;
    password: string;
    name: string;
    isActive: boolean;
    tenantId: string;
    roles: string[]
  }) {
    return this.http.post<any>(`${this.authUsersUlr}/public`, payload);
  }

  updateMemberRole(memberId: string, payload: UpdateMemberRoleRequest | null): Observable<TenantMember> {
    return this.http.patch<TenantMember>(`${this.mgmt}/members/${memberId}/role`, payload);
  }

  removeMember(memberId: string): Observable<void> {
    return this.http.delete<void>(`${this.mgmt}/members/${memberId}`);
  }

  resendInvite(memberId: string): Observable<void> {
    return this.http.post<void>(`${this.mgmt}/members/${memberId}/resend-invite`, {});
  }


  getRoles(tenantId = 'public'): Observable<Role[]> {
    const tId = tenantId || 'public';
    return this.http.get<Role[]>(`${this.base}/tenant/${encodeURIComponent(tId)}`);
  }

  getUserRoles(userId: string): Observable<any[]> {
    return this.http.get<any[]>(`${environment.authUrl}/api/role-mappings/user/${userId}`);
  }

  syncUserRoles(userId: string, tenantId: string, roleIds: string[]): Observable<any[]> {
    const tId = tenantId || 'public';
    return this.http.put<any[]>(`${environment.authUrl}/api/role-mappings/user/${userId}/tenant/${tId}/sync`, roleIds);
  }

  createRole(role: Partial<CreateRoleRequest>): Observable<Role> {
    return this.http.post<Role>(this.base, role);
  }

  deleteRole(roleId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${roleId}`);
  }
  /** ── Privileges ── */

  /** Catalog: all privileges + actions */
  getPrivilegeCatalog(): Observable<PrivilegeDTO[]> {
    return this.http.get<PrivilegeDTO[]>(`${this.base}/catalog`);
  }

  /** Privileges assigned to a role */
  getPrivilegesForRole(roleId: string): Observable<UserPrivilegeDTO[]> {
    return this.http.get<UserPrivilegeDTO[]>(`${this.base}/${roleId}/privileges`);
  }

  /** Bulk assign/remove privileges for a role */
  updateRolePermissions(
    roleId: string,
    payload: { permissions: string[] },
    existingPrivileges: UserPrivilegeDTO[] = []
  ): Observable<string> {
    const selectedKeys = new Set(payload.permissions);
    const existingMap = new Map<string, UserPrivilegeDTO>();
    existingPrivileges.forEach(p => existingMap.set(`${p.privilege}:${p.action}`, p));

    // 1. Privileges to assign (selected keys not present in existingPrivileges)
    const toAssign: PrivilegeAssignmentRequest[] = payload.permissions
      .filter(pKey => !existingMap.has(pKey))
      .map(pKey => {
        const [priv, action] = pKey.split(':');
        return { privilege: priv, action, area: 'PLATFORM' };
      });

    // 2. Privileges to remove (UUIDs of existingPrivileges not present in selectedKeys)
    const toRemove: string[] = existingPrivileges
      .filter(p => !selectedKeys.has(`${p.privilege}:${p.action}`))
      .map(p => p.id);

    const request: BulkPrivilegeUpdateRequest = {
      roleId,
      toAssign,
      toRemove
    };

    return this.http.put<string>(`${this.base}/${roleId}/privileges/bulk`, request);
  }

    // ── Tenant Management (SUPER_ADMIN) ──────────────────────────────────────

  getAllTenants(): Observable<import('../settings.models').TenantSummary[]> {
    return this.http.get<import('../settings.models').TenantSummary[]>(`${this.tenantBaseUrl}`);
  }

  getTenantDetail(tenantId: string): Observable<import('../settings.models').TenantDetail> {
    return this.http.get<import('../settings.models').TenantDetail>(`${this.tenantBaseUrl}/${tenantId}`);
  }

  getTenantOverview(tenantId: string): Observable<import('../settings.models').TenantOverview> {
    return this.http.get<import('../settings.models').TenantOverview>(`${this.tenantBaseUrl}/${encodeURIComponent(tenantId)}/overview`);
  }

  setupTenant(payload: import('../settings.models').SetupTenantRequest): Observable<any> {
    return this.http.post<any>(`${this.tenantBaseUrl}/setup-tenant`, payload);
  }

  reprovisionTenant(tenantId: string): Observable<void> {
    return this.http.post<void>(`${this.tenantBaseUrl}/${encodeURIComponent(tenantId)}/reprovision`, {});
  }

  approveTenant(tenantId: string, payload: import('../settings.models').ApproveTenantRequest): Observable<import('../settings.models').TenantDetail> {
    return this.http.post<import('../settings.models').TenantDetail>(`${this.tenantBaseUrl}/${tenantId}/approve`, payload);
  }

  suspendTenant(tenantId: string, tenant?: import('../settings.models').TenantSummary): Observable<any> {
    if (tenant) {
      return this.http.put(`${this.tenantBaseUrl}/${tenantId}`, { ...tenant, tenantActive: false });
    }
    return this.http.patch<void>(`${this.tenantBaseUrl}/${tenantId}/suspend`, {});
  }

  reactivateTenant(tenantId: string, tenant?: import('../settings.models').TenantSummary): Observable<any> {
    if (tenant) {
      return this.http.put(`${this.tenantBaseUrl}/${tenantId}`, { ...tenant, tenantActive: true });
    }
    return this.http.patch<void>(`${this.tenantBaseUrl}/${tenantId}/reactivate`, {});
  }

  deleteTenant(tenantId: string): Observable<void> {
    return this.http.delete<void>(`${this.tenantBaseUrl}/${tenantId}`);
  }

  updateTenant(tenantId: string, payload: any): Observable<import('../settings.models').TenantDetail> {
    return this.http.put<import('../settings.models').TenantDetail>(`${this.tenantBaseUrl}/${tenantId}`, payload);
  }

  updateTenantPlan(tenantId: string, plan: string): Observable<import('../settings.models').TenantDetail> {
    return this.http.patch<import('../settings.models').TenantDetail>(`${this.tenantBaseUrl}/${tenantId}/plan`, { plan });
  }

  getTenantFeatures(tenantId: string): Observable<{ data: { tenantId: string; features: Record<string, boolean> } }> {
    return this.http.get<any>(`${this.tenantBaseUrl}/${tenantId}/features`);
  }

  updateTenantFeatures(tenantId: string, features: Record<string, boolean>): Observable<any> {
    return this.http.put<any>(`${this.tenantBaseUrl}/${tenantId}/features`, features);
  }

  getMyTenantFeatures(): Observable<{ data: { tenantId: string; features: Record<string, boolean> } }> {
    return this.http.get<any>(`${this.tenantBaseUrl}/me/features`);
  }

  getFeatureCatalog(): Observable<any> {
    return this.http.get<any>(`${this.tenantBaseUrl}/features/catalog`);
  }

  getUserFeatures(userId: string): Observable<any> {
    return this.http.get<any>(`${this.tenantBaseUrl}/users/${userId}/features`);
  }

  updateUserFeatures(userId: string, features: Record<string, boolean>): Observable<any> {
    return this.http.put<any>(`${this.tenantBaseUrl}/users/${userId}/features`, features);
  }

  // ── Public tenant registration (from login page) ─────────────────────────

  requestTenant(payload: import('../settings.models').TenantRegistrationRequest): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${environment.authUrl}/api/v1.0/tenant-registration-requests`, payload);
  }

  checkTenantSlug(slug: string): Observable<{ available: boolean }> {
    return this.http.get<{ available: boolean }>(`${environment.authUrl}/api/v1.0/tenants/check-slug/${slug}`);
  }

 // ── MFA Policy ────────────────────────────────────────────────────────────

  getMfaPolicy(): Observable<import('../settings.models').MfaPolicy> {
    return this.http.get<import('../settings.models').MfaPolicy>(`${this.auth}/me/mfa/policy`);
  }

  updateMfaPolicy(requireAny: boolean): Observable<import('../settings.models').MfaPolicy> {
    return this.http.patch<import('../settings.models').MfaPolicy>(`${this.auth}/me/mfa/policy`, { requireAny });
  }

  updateMfaMethodEnforcement(methodId: string, enforcement: string): Observable<import('../settings.models').MfaMethod> {
    return this.http.patch<import('../settings.models').MfaMethod>(`${this.auth}/me/mfa/methods/${methodId}`, { enforcement });
  }

  reorderMfaMethods(orderedIds: string[]): Observable<void> {
    return this.http.patch<void>(`${this.auth}/me/mfa/methods/order`, { orderedIds });
  }

  removeMfaMethod(methodId: string): Observable<void> {
    return this.http.delete<void>(`${this.auth}/me/mfa/methods/${methodId}`);
  }

  // ── TOTP ──────────────────────────────────────────────────────────────────

  initTotpSetup(): Observable<import('../settings.models').TotpSetupResponse> {
    return this.http.post<import('../settings.models').TotpSetupResponse>(`${this.auth}/me/mfa/totp/init`, {});
  }

  verifyAndEnrollTotp(payload: import('../settings.models').TotpVerifyRequest): Observable<import('../settings.models').MfaMethod> {
    return this.http.post<import('../settings.models').MfaMethod>(`${this.auth}/me/mfa/totp/verify`, payload);
  }

  // ── Email OTP ─────────────────────────────────────────────────────────────

  initEmailOtpSetup(payload: import('../settings.models').EmailOtpEnrollRequest): Observable<void> {
    return this.http.post<void>(`${this.auth}/me/mfa/email-otp/init`, payload);
  }

  verifyEmailOtp(payload: import('../settings.models').EmailOtpVerifyRequest): Observable<import('../settings.models').MfaMethod> {
    return this.http.post<import('../settings.models').MfaMethod>(`${this.auth}/me/mfa/email-otp/verify`, payload);
  }

  // ── SMS OTP ───────────────────────────────────────────────────────────────

  initSmsOtpSetup(payload: import('../settings.models').SmsOtpEnrollRequest): Observable<void> {
    return this.http.post<void>(`${this.auth}/me/mfa/sms-otp/init`, payload);
  }

  verifySmsOtp(payload: import('../settings.models').SmsOtpVerifyRequest): Observable<import('../settings.models').MfaMethod> {
    return this.http.post<import('../settings.models').MfaMethod>(`${this.auth}/me/mfa/sms-otp/verify`, payload);
  }

  // ── Security Questions ────────────────────────────────────────────────────

  getSecurityQuestions(): Observable<import('../settings.models').SecurityQuestion[]> {
    return this.http.get<import('../settings.models').SecurityQuestion[]>(`${this.auth}/me/mfa/security-questions/list`);
  }

  enrollSecurityQuestions(payload: import('../settings.models').SecurityQuestionsEnrollRequest): Observable<import('../settings.models').MfaMethod> {
    return this.http.post<import('../settings.models').MfaMethod>(`${this.auth}/me/mfa/security-questions/enroll`, payload);
  }

  // ── SAML / SSO ────────────────────────────────────────────────────────────

  getSamlConfig(): Observable<import('../settings.models').SamlConfiguration> {
    return this.http.get<import('../settings.models').SamlConfiguration>(`${this.mgmt}/saml`);
  }

  upsertSamlConfig(payload: import('../settings.models').UpsertSamlRequest): Observable<import('../settings.models').SamlConfiguration> {
    return this.http.post<import('../settings.models').SamlConfiguration>(`${this.mgmt}/saml`, payload);
  }

  verifySamlConfig(): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>(`${this.mgmt}/saml/verify`, {});
  }

  deleteSamlConfig(): Observable<void> {
    return this.http.delete<void>(`${this.mgmt}/saml`);
  }

  getEmailProviders(): Observable<EmailProviderConfig[]> {
    return this.http.get<EmailProviderConfig[]>(`${this.emailBaseUrl}`);
  }

  getEmailProvider(id: string): Observable<EmailProviderConfig> {
    return this.http.get<EmailProviderConfig>(`${this.emailBaseUrl}/${id}`);
  }

  createEmailProvider(payload: CreateEmailProviderRequest): Observable<EmailProviderConfig> {
    return this.http.post<EmailProviderConfig>(`${this.emailBaseUrl}`, payload);
  }

  updateEmailProvider(id: string, payload: UpdateEmailProviderRequest): Observable<EmailProviderConfig> {
    return this.http.put<EmailProviderConfig>(`${this.emailBaseUrl}/${id}`, payload);
  }

  deleteEmailProvider(id: string): Observable<void> {
    return this.http.delete<void>(`${this.emailBaseUrl}/${id}`);
  }

  setDefaultEmailProvider(id: string): Observable<EmailProviderConfig> {
    return this.http.put<EmailProviderConfig>(`${this.emailBaseUrl}/${id}/set-default`, {});
  }

  testEmailProvider(id: string, payload: TestEmailRequest): Observable<TestEmailResponse> {
    return this.http.post<TestEmailResponse>(`${this.emailBaseUrl}/${id}/test`, payload);
  }

  getEmailDeliveryLogs(opts: {
    status?: string;
    category?: string;
    search?: string;
    page?: number;
    size?: number;
  } = {}): Observable<{ content: EmailDeliveryLog[]; totalElements: number; totalPages: number; number: number; size: number }> {
    const params: Record<string, string> = {
      page: String(opts.page ?? 0),
      size: String(opts.size ?? 20),
    };
    if (opts.status && opts.status !== 'ALL') params['status'] = opts.status;
    if (opts.category && opts.category !== 'ALL') params['category'] = opts.category;
    if (opts.search && opts.search.trim()) params['search'] = opts.search.trim();
    return this.http.get<any>(`${environment.emailUrl}/api/v1/email-delivery-logs`, { params });
  }

  getEmailProviderStatus(): Observable<EmailProviderHealth> {
    return this.http.get<EmailProviderHealth>(`${environment.emailUrl}/api/v1/email-delivery-logs/provider-status`);
  }

// ─────────────────────────────────────────────────────────────────────────────
 
/** GET /api/v1.0/tenant-registration-requests */
getTenantRegistrationRequests(): Observable<TenantRegistrationRequest[]> {
  return this.http.get<TenantRegistrationRequest[]>(
    `${this.tenantRequestUrl}`
  );
}
 
/** GET /api/v1.0/tenant-registration-requests/:id */
getTenantRegistrationRequest(id: number): Observable<TenantRegistrationRequest> {
  return this.http.get<TenantRegistrationRequest>(
    `${this.tenantRequestUrl}/${id}`
  );
}
 
/** POST /api/v1.0/tenant-registration-requests/:id/approve */
approveRequest(id: number): Observable<void> {
  return this.http.post<void>(
    `${this.tenantRequestUrl}/${id}/approve`,
    {}
  );
}
 
/** POST /api/v1.0/tenant-registration-requests/:id/reject?comments=... */
rejectRequest(id: number, comments: string): Observable<void> {
  return this.http.post<void>(
    `${this.tenantRequestUrl}/${id}/reject`,
    null,
    { params: { comments } }
  );
}
 
/**
 * Slug availability check.
 * You can implement this as a lightweight HEAD or GET endpoint, e.g.:
 *   GET /api/v1.0/tenant-registration-requests/slug-check?slug=acme-corp
 * returning { available: boolean }
 *
 * Or reuse the 409 from createRequest — but a dedicated endpoint
 * gives a better UX (async validator without a full form submit).
 */
checkSlugAvailability(slug: string): Observable<boolean> {
  return this.http.get<{ available: boolean }>(
    `${this.authUsersUlr}/tenant-registration-requests/slug-check`,
    { params: { slug } }
  ).pipe(map(r => r.available));
}

// ─── User Groups API ────────────────────────────────────────────────────────

getUserGroups(tenantId?: string): Observable<UserGroup[]> {
  const params = tenantId ? { tenantId } : undefined;
  return this.http.get<UserGroup[]>(this.userGroupsUrl, { params });
}

getUserGroupById(id: string): Observable<UserGroup> {
  return this.http.get<UserGroup>(`${this.userGroupsUrl}/${id}`);
}

createUserGroup(payload: CreateUserGroupRequest, tenantId?: string): Observable<UserGroup> {
  const params = tenantId ? { tenantId } : undefined;
  return this.http.post<UserGroup>(this.userGroupsUrl, payload, { params });
}

updateUserGroup(id: string, payload: CreateUserGroupRequest): Observable<UserGroup> {
  return this.http.put<UserGroup>(`${this.userGroupsUrl}/${id}`, payload);
}

deleteUserGroup(id: string): Observable<void> {
  return this.http.delete<void>(`${this.userGroupsUrl}/${id}`);
}

syncGroupMembers(groupId: string, memberUserIds: string[]): Observable<UserGroup> {
  return this.http.put<UserGroup>(`${this.userGroupsUrl}/${groupId}/members`, memberUserIds);
}
}


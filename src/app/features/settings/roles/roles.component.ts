import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Role, TenantSummary } from '../settings.models';
import { PrivilegeDTO, SettingsService, UserPrivilegeDTO } from '../services/settings.service';
import { AuthService } from '../../../core/services/auth.service';

export interface PermissionItem { key: string; label: string; desc: string; }
export interface PermissionGroup { label: string; area?: string; icon: string; perms: PermissionItem[]; }

@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, FormsModule,
    MatIconModule, MatButtonModule,
    MatSlideToggleModule, MatMenuModule,
    MatProgressSpinnerModule, MatSnackBarModule,
  ],
  templateUrl: './roles.component.html',
  styleUrls: ['./roles.component.scss'],
})
export class RolesComponent implements OnInit {
  roles: Role[] = [];
  selectedRole: Role | null = null;
  loading  = true;
  saving   = false;

  isSuperAdmin = false;
  tenants: TenantSummary[] = [];
  selectedTenantId = 'public';

  // Search filter
  searchQuery = '';

  // Local mutable permission set for the selected role
  localPerms = new Set<string>();

  groups: PermissionGroup[] = [];

  // New role form
  showNewRole = false;
  newRoleForm!: FormGroup;
  creatingRole = false;

  constructor(
    private fb: FormBuilder,
    private settingsService: SettingsService,
    private authService: AuthService,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.isSuperAdmin = this.authService.isSuperAdmin;
    this.selectedTenantId = this.authService.currentUser?.tenant?.tenantId || 'public';

    this.newRoleForm = this.fb.group({
      name:        ['', [Validators.required, Validators.maxLength(40)]],
      description: ['', Validators.maxLength(120)],
    });

    if (this.isSuperAdmin) {
      this.settingsService.getAllTenants().subscribe({
        next: list => { this.tenants = list || []; },
        error: () => {},
      });
    }

    this.loadRoles();
    this.loadPrivileges();
  }

  onTenantChange(tenantId: string): void {
    if (!tenantId || tenantId === this.selectedTenantId) return;
    this.selectedTenantId = tenantId;
    this.selectedRole = null;
    this.existingPrivileges = [];
    this.localPerms = new Set<string>();
    this.loadRoles();
  }

  private loadRoles(): void {
    this.loading = true;
    this.settingsService.getRoles(this.selectedTenantId).subscribe({
      next: (roles) => {
        this.roles = roles || [];
        if (this.roles.length) {
          this.selectRole(this.roles[0]);
        } else {
          this.selectedRole = null;
          this.loading = false;
        }
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Failed to load roles.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  private loadPrivileges(): void {
    this.settingsService.getPrivilegeCatalog().subscribe({
      next: (privileges: PrivilegeDTO[]) => {
        this.groups = privileges.map(priv => ({
          label: priv.privilege,
          area: priv.area,
          icon: this.getGroupIcon(priv.privilege),
          perms: priv.actions.map(act => ({
            key: `${priv.privilege}:${act.action}`,
            label: act.action,
            desc: act.description
          }))
        }));
      },
      error: () => {
        this.snackBar.open('Failed to load privileges.', 'Dismiss', { duration: 4000 });
      }
    });
  }

  private getGroupIcon(privilegeName: string): string {
    switch (privilegeName) {
      case 'SPACES': return 'grid_view';
      case 'FIELDS': return 'view_column';
      case 'FORMS': return 'description';
      case 'RECORDS': return 'table_chart';
      case 'WORKFLOWS': return 'alt_route';
      case 'MEMBERS_SETTINGS': return 'group';
      case 'MANAGE_PERMISSIONS': return 'admin_panel_settings';
      case 'CONFIGURE_SECURITY': return 'security';
      case 'VIEW_AUDIT_LOGS': return 'receipt_long';
      case 'PLATFORM_CONFIG': return 'settings_applications';
      case 'TENANT_MANAGEMENT': return 'corporate_fare';
      case 'MANAGE_INTEGRATIONS': return 'extension';
      case 'MANAGE_WEBHOOKS': return 'webhook';
      case 'AI_ASSISTANT': return 'auto_awesome';
      case 'MANAGE_NOTIFICATIONS': return 'mark_email_read';
      case 'EMAIL_PROVIDERS': return 'mail_lock';
      case 'SYSTEM_NOTIFICATIONS': return 'notifications_active';
      case 'URL_SHORTENER': return 'link';
      default: return 'lock';
    }
  }

  get filteredGroups(): PermissionGroup[] {
    if (!this.searchQuery.trim()) return this.groups;
    const q = this.searchQuery.toLowerCase().trim();
    return this.groups
      .map(group => {
        const matchingPerms = group.perms.filter(
          p => p.label.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q) || p.key.toLowerCase().includes(q) || (group.label && group.label.toLowerCase().includes(q))
        );
        return matchingPerms.length > 0 ? { ...group, perms: matchingPerms } : null;
      })
      .filter((g): g is PermissionGroup => g !== null);
  }

  get totalPermissionsCount(): number {
    let count = 0;
    this.groups.forEach(g => count += g.perms.length);
    return count;
  }

  get enabledPermissionsCount(): number {
    return this.localPerms.size;
  }

  selectAllGlobal(): void {
    if (this.selectedRole?.isSystem) return;
    this.groups.forEach(g => g.perms.forEach(p => this.localPerms.add(p.key)));
    this.localPerms = new Set(this.localPerms);
  }

  clearAllGlobal(): void {
    if (this.selectedRole?.isSystem) return;
    this.localPerms.clear();
    this.localPerms = new Set(this.localPerms);
  }

  duplicateRole(role: Role): void {
    this.showNewRole = true;
    this.newRoleForm.patchValue({
      name: `${role.name} (Copy)`,
      description: `Copied from ${role.name}: ${role.description || ''}`,
    });
  }

  existingPrivileges: UserPrivilegeDTO[] = [];

  selectRole(role: Role): void {
    this.selectedRole = role;
    this.localPerms   = new Set(role.permissions);

    // Fetch privileges for the selected role
    this.settingsService.getPrivilegesForRole(role.id).subscribe({
      next: (privileges: UserPrivilegeDTO[]) => {
        this.existingPrivileges = privileges || [];
        this.localPerms = new Set(
          this.existingPrivileges.map(p => `${p.privilege}:${p.action}`)
        );
        this.loading = false;
      },
      error: () => {
        this.snackBar.open('Failed to load role privileges.', 'Dismiss', { duration: 4000 });
        this.loading = false;
      }
    });
  }

  // ── Permission toggles ───────────────────────────────────────────────────
  hasPermission(key: string): boolean {
    return this.localPerms.has(key);
  }

  togglePermission(key: string): void {
    if (this.selectedRole?.isSystem) return;
    this.localPerms.has(key) ? this.localPerms.delete(key) : this.localPerms.add(key);
    this.localPerms = new Set(this.localPerms);
  }

  allInGroup(group: PermissionGroup): boolean {
    return group.perms.every(p => this.localPerms.has(p.key));
  }

  toggleGroup(group: PermissionGroup): void {
    if (this.selectedRole?.isSystem) return;
    const all = this.allInGroup(group);
    group.perms.forEach(p => all ? this.localPerms.delete(p.key) : this.localPerms.add(p.key));
    this.localPerms = new Set(this.localPerms);
  }

  get isDirty(): boolean {
    if (!this.selectedRole) return false;
    const originalKeys = new Set(this.existingPrivileges.map(p => `${p.privilege}:${p.action}`));
    if (originalKeys.size !== this.localPerms.size) return true;
    for (const p of this.localPerms) if (!originalKeys.has(p)) return true;
    return false;
  }

  savePermissions(): void {
    if (!this.selectedRole || this.saving) return;
    this.saving = true;
    const targetRole = this.selectedRole;
    this.settingsService
      .updateRolePermissions(targetRole.id, { permissions: [...this.localPerms] }, this.existingPrivileges)
      .subscribe({
        next: () => {
          this.saving = false;
          this.snackBar.open('Role permissions saved successfully', undefined, { duration: 3000 });
          this.selectRole(targetRole);
        },
        error: (e) => {
          console.error("Error saving permissions ", e);
          this.saving = false;
          this.snackBar.open('Failed to save permissions.', 'Dismiss', { duration: 4000 });
        },
      });
  }

  // ── Create role ──────────────────────────────────────────────────────────
  createRole(): void {
    if (this.newRoleForm.invalid || this.creatingRole) return;
    this.creatingRole = true;
    const v = this.newRoleForm.value;
    this.settingsService.createRole({
      name:        v.name.trim(),
      description: v.description?.trim() ?? '',
    }).subscribe({
      next: (role) => {
        this.roles = [...this.roles, role];
        this.selectRole(role);
        this.showNewRole = false;
        this.newRoleForm.reset();
        this.creatingRole = false;
        this.snackBar.open(`Role "${role.name}" created`, undefined, { duration: 3000 });
      },
      error: () => {
        this.creatingRole = false;
        this.snackBar.open('Failed to create role.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  deleteRole(role: Role): void {
    this.settingsService.deleteRole(role.id).subscribe({
      next: () => {
        this.roles = this.roles.filter(r => r.id !== role.id);
        if (this.selectedRole?.id === role.id) {
          this.selectedRole = this.roles[0] ?? null;
          if (this.selectedRole) this.localPerms = new Set(this.selectedRole.permissions);
        }
        this.snackBar.open(`"${role.name}" deleted`, undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to delete role.', 'Dismiss', { duration: 4000 }),
    });
  }

  roleBadgeClass(role: Role): string {
    const name = role.name.toLowerCase();
    if (name.includes('admin')) return 'role-badge--admin';
    if (name.includes('viewer')) return 'role-badge--viewer';
    return 'role-badge--member';
  }

  get f() { return this.newRoleForm.controls; }
}
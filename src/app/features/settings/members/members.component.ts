import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDividerModule } from '@angular/material/divider';
import { ActivatedRoute, Router } from '@angular/router';

import { SettingsService } from '../services/settings.service';
import { TenantMember, Role, UserGroup, CreateUserGroupRequest, TenantSummary } from '../settings.models';
import { AuthService } from '../../../core/services/auth.service';
import { AuthUser } from '../../../core/models/auth.models';

interface MemberWithRoleDetails extends TenantMember {
  assignedRoles: Role[];
  assignedRoleIds: string[];
}

@Component({
  selector: 'app-members',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, FormsModule,
    MatIconModule, MatButtonModule, MatMenuModule,
    MatProgressSpinnerModule, MatSnackBarModule, MatDividerModule,
  ],
  templateUrl: './members.component.html',
  styleUrls: ['./members.component.scss'],
})
export class MembersComponent implements OnInit {
  activeTab: 'members' | 'groups' = 'members';

  members: MemberWithRoleDetails[] = [];
  loading = true;
  showInvite = false;
  inviting = false;
  inviteForm!: FormGroup;
  currentUser!: AuthUser;
  isSuperAdmin = false;
  tenants: TenantSummary[] = [];
  selectedTenantId = 'public';

  // Pagination & server-side filters
  searchQuery = '';
  statusFilter: 'ALL' | 'ACTIVE' | 'INACTIVE' = 'ALL';
  page = 0;
  readonly pageSize = 20;
  totalMembers = 0;
  totalPages = 0;
  private searchTimer: any = null;

  roles: Role[] = [];

  // ── User Groups State ───────────────────────────────────────────────────
  userGroups: UserGroup[] = [];
  loadingGroups = false;
  showGroupModal = false;
  editingGroup: UserGroup | null = null;
  groupForm!: FormGroup;
  savingGroup = false;

  // ── Manage Members Modal ────────────────────────────────────────────────
  showMembersModal = false;
  managingGroup: UserGroup | null = null;
  groupMemberSearchQuery = '';
  selectedGroupMemberIdsMap: Record<string, boolean> = {};
  savingGroupMembers = false;

  // ── Member Drawer State ──────────────────────────────────────────────────
  selectedMember: MemberWithRoleDetails | null = null;
  drawerOpen = false;
  selectedRoleIdsMap: Record<string, boolean> = {};
  savingRoles = false;
  activeDrawerTab: 'roles' | 'details' | 'actions' = 'roles';

  // ── Create User Form ─────────────────────────────────────────────────────
  showCreateUser = false;
  creatingUser = false;
  createUserForm!: FormGroup;

  constructor(
    private fb: FormBuilder,
    private settingsService: SettingsService,
    private authService: AuthService,
    private snackBar: MatSnackBar,
    private route: ActivatedRoute,
    private router: Router,
  ) { }

  ngOnInit(): void {
    this.currentUser = this.authService.currentUser;
    this.isSuperAdmin = this.authService.isSuperAdmin;
    const qpTenant = this.route.snapshot.queryParamMap.get('tenantId');
    this.selectedTenantId = (this.isSuperAdmin && qpTenant)
      ? qpTenant
      : (this.currentUser?.tenant?.tenantId || 'public');
    this.initForms();

    if (this.isSuperAdmin) {
      this.settingsService.getAllTenants().subscribe({
        next: (list) => {
          this.tenants = list || [];
        },
        error: () => {},
      });
    }

    this.loadData();
    this.loadUserGroups();
  }

  onTenantChange(tenantId: string): void {
    if (!tenantId || tenantId === this.selectedTenantId) return;
    this.selectedTenantId = tenantId;
    this.page = 0;
    this.drawerOpen = false;
    this.selectedMember = null;
    this.loadData();
    this.loadUserGroups();
  }

  onSearchChange(query: string): void {
    this.searchQuery = query;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page = 0;
      this.loadMembers();
    }, 300);
  }

  onStatusFilterChange(status: 'ALL' | 'ACTIVE' | 'INACTIVE'): void {
    this.statusFilter = status;
    this.page = 0;
    this.loadMembers();
  }

  changePage(delta: number): void {
    const next = this.page + delta;
    if (next < 0 || next >= this.totalPages) return;
    this.page = next;
    this.loadMembers();
  }

  private initForms(): void {
    this.inviteForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      role: ['MEMBER', Validators.required],
    });

    this.createUserForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(3)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      role: [null],
    });

    this.groupForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      description: [''],
    });
  }

  private loadData(): void {
    this.loading = true;
    const tId = this.selectedTenantId || 'public';
    this.settingsService.getRoles(tId).subscribe({
      next: (roles) => {
        this.roles = roles;
        this.loadMembers();
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Failed to load system roles.', 'Dismiss', { duration: 4000 });
      }
    });
  }

  private loadMembers(): void {
    this.loading = true;
    const tId = this.isSuperAdmin ? this.selectedTenantId : undefined;
    const active = this.statusFilter === 'ALL' ? null : this.statusFilter === 'ACTIVE';

    this.settingsService.getMembersPaged({
      tenantId: tId,
      search: this.searchQuery,
      active,
      page: this.page,
      size: this.pageSize,
    }).subscribe({
      next: (res) => {
        const list = res?.content || [];
        this.totalMembers = res?.totalElements ?? list.length;
        this.totalPages = res?.totalPages ?? 1;
        this.page = res?.number ?? this.page;

        this.members = list.map(m => ({
          ...m,
          assignedRoles: [],
          assignedRoleIds: []
        }));
        this.loading = false;

        this.members.forEach(member => {
          this.fetchRolesForMember(member);
        });
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Failed to load members.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  loadUserGroups(): void {
    this.loadingGroups = true;
    const tId = this.isSuperAdmin ? this.selectedTenantId : undefined;
    this.settingsService.getUserGroups(tId).subscribe({
      next: (groups) => {
        this.userGroups = groups || [];
        this.loadingGroups = false;
      },
      error: () => {
        this.loadingGroups = false;
        this.snackBar.open('Failed to load user groups.', 'Dismiss', { duration: 4000 });
      }
    });
  }

  getMemberUserGroups(memberId: string): UserGroup[] {
    if (!memberId) return [];
    return this.userGroups.filter(g => (g.memberUserIds || []).includes(memberId));
  }

  getRoleId(role: Role): string {
    return role.roleId ?? role.id;
  }

  fetchRolesForMember(member: MemberWithRoleDetails): void {
    if (!member.id) return;
    this.settingsService.getUserRoles(member.id).subscribe({
      next: (mappings) => {
        const roleIds = (mappings || []).map(m => m.roleId);
        member.assignedRoleIds = roleIds;
        member.assignedRoles = this.roles.filter(r => roleIds.includes(this.getRoleId(r)));
      },
      error: () => {}
    });
  }

  // ── Group CRUD ───────────────────────────────────────────────────────────

  openCreateGroupModal(): void {
    this.editingGroup = null;
    this.groupForm.reset({
      name: '',
      description: '',
    });
    this.showGroupModal = true;
  }

  openEditGroupModal(group: UserGroup): void {
    this.editingGroup = group;
    this.groupForm.patchValue({
      name: group.name,
      description: group.description || '',
    });
    this.showGroupModal = true;
  }

  closeGroupModal(): void {
    this.showGroupModal = false;
    this.editingGroup = null;
  }

  saveGroup(): void {
    if (this.groupForm.invalid || this.savingGroup) return;
    this.savingGroup = true;
    const v = this.groupForm.value;

    const payload: CreateUserGroupRequest = {
      name: v.name.trim(),
      description: v.description ? v.description.trim() : '',
    };

    if (this.editingGroup) {
      this.settingsService.updateUserGroup(this.editingGroup.id, payload).subscribe({
        next: (updated) => {
          this.savingGroup = false;
          this.closeGroupModal();
          this.snackBar.open(`Group "${updated.name}" updated successfully`, undefined, { duration: 3000 });
          this.loadUserGroups();
        },
        error: () => {
          this.savingGroup = false;
          this.snackBar.open('Failed to update group.', 'Dismiss', { duration: 4000 });
        }
      });
    } else {
      const tId = this.isSuperAdmin ? this.selectedTenantId : undefined;
      this.settingsService.createUserGroup(payload, tId).subscribe({
        next: (created) => {
          this.savingGroup = false;
          this.closeGroupModal();
          this.snackBar.open(`User group "${created.name}" created successfully`, undefined, { duration: 3000 });
          this.loadUserGroups();
        },
        error: () => {
          this.savingGroup = false;
          this.snackBar.open('Failed to create group.', 'Dismiss', { duration: 4000 });
        }
      });
    }
  }

  deleteGroup(group: UserGroup): void {
    if (!confirm(`Are you sure you want to delete the group "${group.name}"?`)) return;
    this.settingsService.deleteUserGroup(group.id).subscribe({
      next: () => {
        this.userGroups = this.userGroups.filter(g => g.id !== group.id);
        this.snackBar.open(`Group "${group.name}" deleted`, undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to delete group.', 'Dismiss', { duration: 4000 })
    });
  }

  // ── Manage Group Members Modal ───────────────────────────────────────────

  openManageMembersModal(group: UserGroup): void {
    this.managingGroup = group;
    this.groupMemberSearchQuery = '';
    this.selectedGroupMemberIdsMap = {};

    const existingMemberIds = group.memberUserIds || [];
    this.members.forEach(m => {
      this.selectedGroupMemberIdsMap[m.id] = existingMemberIds.includes(m.id);
    });

    this.showMembersModal = true;
  }

  closeMembersModal(): void {
    this.showMembersModal = false;
    this.managingGroup = null;
  }

  toggleGroupMember(memberId: string): void {
    this.selectedGroupMemberIdsMap[memberId] = !this.selectedGroupMemberIdsMap[memberId];
  }

  get filteredMembersForGroup(): MemberWithRoleDetails[] {
    if (!this.groupMemberSearchQuery.trim()) return this.members;
    const q = this.groupMemberSearchQuery.toLowerCase();
    return this.members.filter(m => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q));
  }

  saveGroupMembers(): void {
    if (!this.managingGroup || this.savingGroupMembers) return;
    this.savingGroupMembers = true;

    const selectedIds = Object.keys(this.selectedGroupMemberIdsMap)
      .filter(id => this.selectedGroupMemberIdsMap[id]);

    this.settingsService.syncGroupMembers(this.managingGroup.id, selectedIds).subscribe({
      next: (updatedGroup) => {
        this.savingGroupMembers = false;
        this.closeMembersModal();
        this.snackBar.open(`Updated members for "${updatedGroup.name}"`, undefined, { duration: 3000 });
        this.loadUserGroups();
      },
      error: () => {
        this.savingGroupMembers = false;
        this.snackBar.open('Failed to update group members.', 'Dismiss', { duration: 4000 });
      }
    });
  }

  // ── User Detail Drawer ───────────────────────────────────────────────────

  openMemberDetails(member: MemberWithRoleDetails): void {
    this.selectedMember = member;
    this.drawerOpen = true;
    this.activeDrawerTab = 'roles';

    this.selectedRoleIdsMap = {};
    this.roles.forEach(role => {
      const rId = this.getRoleId(role);
      this.selectedRoleIdsMap[rId] = member.assignedRoleIds.includes(rId);
    });
  }

  closeDrawer(): void {
    this.drawerOpen = false;
    this.selectedMember = null;
  }

  toggleRoleSelection(roleId: string): void {
    this.selectedRoleIdsMap[roleId] = !this.selectedRoleIdsMap[roleId];
  }

  saveRoleAssignments(): void {
    if (!this.selectedMember || this.savingRoles) return;

    const selectedIds = Object.keys(this.selectedRoleIdsMap)
      .filter(id => this.selectedRoleIdsMap[id]);

    this.savingRoles = true;
    const tenantId = this.selectedTenantId || this.currentUser?.tenant?.tenantId || 'public';

    this.settingsService.syncUserRoles(this.selectedMember.id, tenantId, selectedIds).subscribe({
      next: (updatedMappings) => {
        this.savingRoles = false;
        const newRoleIds = (updatedMappings || []).map(m => m.roleId);

        if (this.selectedMember) {
          this.selectedMember.assignedRoleIds = newRoleIds;
          this.selectedMember.assignedRoles = this.roles.filter(r => newRoleIds.includes(this.getRoleId(r)));
        }

        this.snackBar.open('User roles updated successfully!', undefined, { duration: 3000 });
      },
      error: () => {
        this.savingRoles = false;
        this.snackBar.open('Failed to update user roles.', 'Dismiss', { duration: 4000 });
      }
    });
  }

  // ── Invite & Create User ─────────────────────────────────────────────────

  openCreateUser(): void {
    this.showInvite = false;
    this.showCreateUser = true;
  }

  cancelCreateUser(): void {
    this.showCreateUser = false;
    this.createUserForm.reset();
  }

  createUser(): void {
    if (this.createUserForm.invalid || this.creatingUser) return;
    this.creatingUser = true;
    const v = this.createUserForm.value;

    const selectedRole = v.role ? [v.role] : [];

    const payload = {
      email: v.email.trim().toLowerCase(),
      password: v.password,
      name: v.name.trim(),
      isActive: true,
      tenantId: this.isSuperAdmin ? this.selectedTenantId : undefined,
      roles: selectedRole,
    };

    this.settingsService.createUser(payload).subscribe({
      next: () => {
        this.creatingUser = false;
        this.showCreateUser = false;
        this.createUserForm.reset();
        this.snackBar.open(`User ${payload.name} created successfully`, undefined, { duration: 3000 });
        this.loadMembers();
      },
      error: (err) => {
        this.creatingUser = false;
        const msg = err.status === 409 ? 'User already exists' : 'Failed to create user';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      }
    });
  }

  sendInvite(): void {
    if (this.inviteForm.invalid || this.inviting) return;
    this.inviting = true;
    const v = this.inviteForm.value;

    this.settingsService.inviteMember({ email: v.email.trim(), role: v.role }).subscribe({
      next: () => {
        this.inviting = false;
        this.showInvite = false;
        this.inviteForm.reset({ role: 'MEMBER' });
        this.snackBar.open(`Invite sent to ${v.email}`, undefined, { duration: 3000 });
        this.loadMembers();
      },
      error: (err) => {
        this.inviting = false;
        const msg = err.status === 409 ? 'This person is already a member.' : 'Failed to send invite.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      }
    });
  }

  cancelInvite(): void {
    this.showInvite = false;
    this.inviteForm.reset({ role: 'MEMBER' });
  }

  removeMember(member: TenantMember): void {
    this.settingsService.removeMember(member.id).subscribe({
      next: () => {
        this.members = this.members.filter(m => m.id !== member.id);
        if (this.selectedMember?.id === member.id) this.closeDrawer();
        this.snackBar.open(`${member.name} removed`, undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to remove member.', 'Dismiss', { duration: 4000 }),
    });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  initials(name: string): string {
    if (!name) return 'U';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  }

  get f() { return this.inviteForm.controls; }
  get fcu() { return this.createUserForm.controls; }
  get fg() { return this.groupForm.controls; }
}

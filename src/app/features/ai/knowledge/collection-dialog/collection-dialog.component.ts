import { Component, Inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { KbCollection, KbVisibility } from '../../models/ai.models';
import { SettingsService } from '../../../settings/services/settings.service';
import { Role, TenantMember, UserGroup } from '../../../settings/settings.models';

export interface CollectionDialogData {
  collection?: KbCollection;
}

@Component({
  selector: 'app-collection-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule, MatIconModule],
  template: `
    <div class="kb-dialog">
      <div class="kb-dialog__head">
        <mat-icon>{{ isEdit ? 'edit' : 'create_new_folder' }}</mat-icon>
        <span>{{ isEdit ? 'Edit Knowledge Collection' : 'New Knowledge Collection' }}</span>
        <button class="kb-dialog__close" (click)="ref.close()"><mat-icon>close</mat-icon></button>
      </div>

      <div class="kb-dialog__body" [formGroup]="form">
        <div class="field-row">
          <div style="flex: 1">
            <label class="ff-label">Collection name</label>
            <input class="ff-input" formControlName="name" placeholder="e.g. HR & People Policies" />
          </div>
          <div>
            <label class="ff-label">Color</label>
            <div class="color-swatches">
              <button *ngFor="let c of colors" type="button"
                      class="color-dot" [style.background]="c"
                      [class.color-dot--active]="form.value.color === c"
                      (click)="form.patchValue({ color: c })"></button>
            </div>
          </div>
        </div>

        <label class="ff-label" style="margin-top: 12px">Description</label>
        <textarea class="ff-input" rows="2" formControlName="description"
                  placeholder="What kind of knowledge lives here?"></textarea>

        <label class="ff-label" style="margin-top: 14px">Access Control (RBAC)</label>
        <div class="vis-grid">
          <button *ngFor="let v of visibilityOptions" type="button" class="vis-card"
                  [class.vis-card--active]="form.value.visibility === v.value"
                  (click)="form.patchValue({ visibility: v.value })">
            <mat-icon>{{ v.icon }}</mat-icon>
            <div>
              <div class="vis-card__title">{{ v.label }}</div>
              <div class="vis-card__desc">{{ v.desc }}</div>
            </div>
          </button>
        </div>

        <!-- Restricted ACL Pickers -->
        <div *ngIf="form.value.visibility === 'RESTRICTED'" class="acl-box">
          <div class="acl-section">
            <div class="acl-section__label">Allowed Roles</div>
            <div class="chip-pool" *ngIf="roles.length; else noRoles">
              <button *ngFor="let r of roles" type="button" class="acl-chip"
                      [class.acl-chip--on]="hasItem(selectedRoles, roleIdOf(r))"
                      (click)="toggleItem(selectedRoles, roleIdOf(r))">
                <mat-icon>badge</mat-icon>
                {{ r.name }}
              </button>
            </div>
            <ng-template #noRoles><span class="acl-empty">No workspace roles loaded</span></ng-template>
          </div>

          <div class="acl-section">
            <div class="acl-section__label">Allowed User Groups</div>
            <div class="chip-pool" *ngIf="groups.length; else noGroups">
              <button *ngFor="let g of groups" type="button" class="acl-chip"
                      [class.acl-chip--on]="hasItem(selectedGroups, g.id)"
                      (click)="toggleItem(selectedGroups, g.id)">
                <mat-icon>groups</mat-icon>
                {{ g.name }}
              </button>
            </div>
            <ng-template #noGroups><span class="acl-empty">No user groups configured</span></ng-template>
          </div>

          <div class="acl-section">
            <div class="acl-section__label">Specific Users</div>
            <div class="chip-pool" *ngIf="members.length; else noMembers">
              <button *ngFor="let m of members" type="button" class="acl-chip"
                      [class.acl-chip--on]="hasItem(selectedUsers, memberIdOf(m))"
                      (click)="toggleItem(selectedUsers, memberIdOf(m))">
                <mat-icon>person</mat-icon>
                {{ m.name || m.email }}
              </button>
            </div>
            <ng-template #noMembers><span class="acl-empty">No members loaded</span></ng-template>
          </div>
        </div>
      </div>

      <div class="kb-dialog__foot">
        <button class="ff-btn outline" (click)="ref.close()">Cancel</button>
        <button class="ff-btn primary" [disabled]="form.invalid" (click)="submit()">
          <mat-icon>{{ isEdit ? 'save' : 'add' }}</mat-icon>
          {{ isEdit ? 'Save Changes' : 'Create Collection' }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    .kb-dialog { width: 540px; max-width: 94vw; background: var(--ff-surface); color: var(--ff-text-primary); }
    .kb-dialog__head {
      display: flex; align-items: center; gap: 10px; padding: 16px 20px;
      border-bottom: 0.5px solid var(--ff-border); font-size: 15px; font-weight: 600;
      mat-icon { color: var(--ff-accent); }
      span { flex: 1; }
    }
    .kb-dialog__close {
      border: none; background: none; color: var(--ff-text-tertiary); cursor: pointer;
      display: flex; align-items: center; padding: 4px; border-radius: var(--r-md);
      &:hover { background: var(--ff-bg); color: var(--ff-text-primary); }
    }
    .kb-dialog__body { padding: 18px 20px; max-height: 70vh; overflow-y: auto; }
    .kb-dialog__foot {
      display: flex; justify-content: flex-end; gap: 8px; padding: 12px 20px;
      border-top: 0.5px solid var(--ff-border);
    }
    .field-row { display: flex; gap: 14px; align-items: flex-end; }
    .color-swatches { display: flex; gap: 6px; padding: 6px 0; }
    .color-dot {
      width: 22px; height: 22px; border-radius: 50%; border: 2px solid transparent; cursor: pointer;
      &--active { border-color: var(--ff-text-primary); transform: scale(1.1); }
    }
    .vis-grid { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; }
    .vis-card {
      display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px;
      border-radius: var(--r-lg); border: 0.5px solid var(--ff-border);
      background: var(--ff-bg); text-align: left; cursor: pointer; font-family: inherit;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: var(--ff-text-tertiary); margin-top: 2px; }
      &:hover { border-color: var(--ff-border-hover); }
      &--active {
        border-color: var(--ff-accent-ring); background: var(--ff-accent-light);
        mat-icon { color: var(--ff-accent); }
      }
      &__title { font-size: 13px; font-weight: 500; color: var(--ff-text-primary); }
      &__desc { font-size: 11.5px; color: var(--ff-text-secondary); }
    }
    .acl-box {
      margin-top: 14px; padding: 12px; border-radius: var(--r-lg);
      border: 0.5px solid var(--ff-border); background: var(--ff-bg);
      display: flex; flex-direction: column; gap: 12px;
    }
    .acl-section__label {
      font-size: 11px; font-weight: 600; text-transform: uppercase;
      letter-spacing: 0.4px; color: var(--ff-text-tertiary); margin-bottom: 6px;
    }
    .chip-pool { display: flex; flex-wrap: wrap; gap: 6px; }
    .acl-chip {
      display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px;
      border-radius: 16px; border: 0.5px solid var(--ff-border);
      background: var(--ff-surface); color: var(--ff-text-secondary);
      font-size: 12px; cursor: pointer; font-family: inherit;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
      &:hover { border-color: var(--ff-border-hover); color: var(--ff-text-primary); }
      &--on {
        background: var(--ff-accent-light); border-color: var(--ff-accent-ring);
        color: var(--ff-accent); font-weight: 500;
      }
    }
    .acl-empty { font-size: 12px; color: var(--ff-text-tertiary); }
  `],
})
export class CollectionDialogComponent implements OnInit {
  form: FormGroup;
  isEdit: boolean;

  roles: Role[] = [];
  groups: UserGroup[] = [];
  members: TenantMember[] = [];

  selectedRoles: Set<string>;
  selectedGroups: Set<string>;
  selectedUsers: Set<string>;

  readonly colors = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
  readonly visibilityOptions: { value: KbVisibility; label: string; desc: string; icon: string }[] = [
    { value: 'TENANT_PUBLIC', label: 'Workspace Public', desc: 'Visible to everyone in your organization', icon: 'public' },
    { value: 'RESTRICTED', label: 'Restricted (RBAC)', desc: 'Only selected roles, user groups, or members', icon: 'admin_panel_settings' },
    { value: 'PRIVATE', label: 'Private', desc: 'Only you (and admins) can access', icon: 'lock' },
  ];

  constructor(
    private fb: FormBuilder,
    private settingsService: SettingsService,
    private cdr: ChangeDetectorRef,
    public ref: MatDialogRef<CollectionDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: CollectionDialogData,
  ) {
    const col = data?.collection;
    this.isEdit = !!col;
    this.selectedRoles = new Set(col?.allowedRoles ?? []);
    this.selectedGroups = new Set(col?.allowedGroups ?? []);
    this.selectedUsers = new Set(col?.allowedUsers ?? []);

    this.form = this.fb.group({
      name: [col?.name ?? '', [Validators.required, Validators.minLength(2)]],
      description: [col?.description ?? ''],
      color: [col?.color ?? '#6366f1'],
      visibility: [col?.visibility ?? 'RESTRICTED'],
    });
  }

  ngOnInit(): void {
    forkJoin({
      roles: this.settingsService.getRoles().pipe(catchError(() => of([]))),
      groups: this.settingsService.getUserGroups().pipe(catchError(() => of([]))),
      members: this.settingsService.getMembers().pipe(catchError(() => of([]))),
    }).subscribe(({ roles, groups, members }) => {
      this.roles = roles;
      this.groups = groups;
      this.members = members;
      this.cdr.markForCheck();
    });
  }

  roleIdOf(r: Role): string {
    return String(r.roleId ?? r.id);
  }

  memberIdOf(m: TenantMember): string {
    return String(m.userId ?? m.id);
  }

  hasItem(set: Set<string>, id: string): boolean {
    return set.has(id);
  }

  toggleItem(set: Set<string>, id: string): void {
    if (set.has(id)) set.delete(id);
    else set.add(id);
  }

  submit(): void {
    if (this.form.invalid) return;
    this.ref.close({
      ...this.form.value,
      allowedRoles: Array.from(this.selectedRoles),
      allowedGroups: Array.from(this.selectedGroups),
      allowedUsers: Array.from(this.selectedUsers),
    });
  }
}

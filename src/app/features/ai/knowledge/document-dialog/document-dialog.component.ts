import { Component, Inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { KbCollection, KbDocument, KbDocumentStatus, KbVisibility } from '../../models/ai.models';
import { SettingsService } from '../../../settings/services/settings.service';
import { Role, TenantMember, UserGroup } from '../../../settings/settings.models';

export interface DocumentDialogData {
  mode: 'upload' | 'edit';
  collections: KbCollection[];
  defaultCollectionId?: string;
  document?: KbDocument;
  initialFiles?: File[];
}

@Component({
  selector: 'app-document-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule, MatIconModule],
  template: `
    <div class="kb-dialog">
      <div class="kb-dialog__head">
        <mat-icon>{{ isEdit ? 'tune' : 'upload_file' }}</mat-icon>
        <span>{{ isEdit ? 'Document Access & Settings' : 'Upload to Knowledge Base' }}</span>
        <button class="kb-dialog__close" (click)="ref.close()"><mat-icon>close</mat-icon></button>
      </div>

      <div class="kb-dialog__body" [formGroup]="form">
        <!-- File Picker (Upload mode only) -->
        <div *ngIf="!isEdit" class="drop-area"
             [class.drop-area--over]="isDragOver"
             (dragover)="$event.preventDefault(); isDragOver = true"
             (dragleave)="isDragOver = false"
             (drop)="onDrop($event)"
             (click)="fileInput.click()">
          <input #fileInput type="file" multiple
                 accept=".pdf,.docx,.md,.markdown,.txt,.csv,.json,.html,.htm"
                 hidden (change)="onFileSelect($event)" />
          <mat-icon>cloud_upload</mat-icon>
          <div class="drop-area__title">
            {{ files.length ? files.length + ' file(s) selected' : 'Drop files or click to browse' }}
          </div>
          <div class="drop-area__sub">PDF, DOCX, Markdown, TXT, CSV, JSON, HTML</div>
          <div *ngIf="files.length" class="file-pills" (click)="$event.stopPropagation()">
            <span *ngFor="let f of files; let i = index" class="file-pill">
              {{ f.name }}
              <mat-icon (click)="removeFile(i)">close</mat-icon>
            </span>
          </div>
        </div>

        <label class="ff-label" style="margin-top: 12px" *ngIf="isEdit || files.length <= 1">
          Document Title {{ !isEdit ? '(optional)' : '' }}
        </label>
        <input *ngIf="isEdit || files.length <= 1" class="ff-input" formControlName="title"
               placeholder="Auto-filled from filename if blank" />

        <div class="field-row" style="margin-top: 12px">
          <div style="flex: 1">
            <label class="ff-label">Collection</label>
            <select class="ff-input" formControlName="collectionId">
              <option value="">Personal / Uncategorized</option>
              <option *ngFor="let c of data.collections" [value]="c.id">{{ c.name }}</option>
            </select>
          </div>
          <div style="width: 150px">
            <label class="ff-label">Publish Status</label>
            <select class="ff-input" formControlName="status">
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option *ngIf="isEdit" value="ARCHIVED">Archived</option>
            </select>
          </div>
        </div>

        <label class="ff-label" style="margin-top: 12px">Tags (comma-separated)</label>
        <input class="ff-input" formControlName="tagsText" placeholder="e.g. hr, onboarding, 2026" />

        <div class="acl-header" style="margin-top: 14px">
          <label class="ff-label" style="margin: 0">Document Permissions (RBAC)</label>
          <label *ngIf="form.value.collectionId" class="inherit-toggle">
            <input type="checkbox" formControlName="inheritCollectionAcl" />
            <span>Inherit Collection ACL</span>
          </label>
        </div>

        <div *ngIf="!form.value.inheritCollectionAcl || !form.value.collectionId" class="acl-box">
          <div class="vis-pills">
            <button *ngFor="let v of visOptions" type="button" class="vis-pill"
                    [class.vis-pill--on]="form.value.visibility === v.value"
                    (click)="form.patchValue({ visibility: v.value })">
              <mat-icon>{{ v.icon }}</mat-icon>
              {{ v.label }}
            </button>
          </div>

          <ng-container *ngIf="form.value.visibility === 'RESTRICTED'">
            <div class="acl-section">
              <div class="acl-section__label">Roles</div>
              <div class="chip-pool">
                <button *ngFor="let r of roles" type="button" class="acl-chip"
                        [class.acl-chip--on]="selectedRoles.has(roleIdOf(r))"
                        (click)="toggle(selectedRoles, roleIdOf(r))">{{ r.name }}</button>
              </div>
            </div>
            <div class="acl-section">
              <div class="acl-section__label">Groups</div>
              <div class="chip-pool">
                <button *ngFor="let g of groups" type="button" class="acl-chip"
                        [class.acl-chip--on]="selectedGroups.has(g.id)"
                        (click)="toggle(selectedGroups, g.id)">{{ g.name }}</button>
              </div>
            </div>
            <div class="acl-section">
              <div class="acl-section__label">Users</div>
              <div class="chip-pool">
                <button *ngFor="let m of members" type="button" class="acl-chip"
                        [class.acl-chip--on]="selectedUsers.has(memberIdOf(m))"
                        (click)="toggle(selectedUsers, memberIdOf(m))">{{ m.name || m.email }}</button>
              </div>
            </div>
          </ng-container>
        </div>
      </div>

      <div class="kb-dialog__foot">
        <button class="ff-btn outline" (click)="ref.close()">Cancel</button>
        <button class="ff-btn primary" [disabled]="!canSubmit" (click)="submit()">
          <mat-icon>{{ isEdit ? 'save' : 'cloud_upload' }}</mat-icon>
          {{ isEdit ? 'Save Changes' : 'Upload & Index' }}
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
    .drop-area {
      border: 1.5px dashed var(--ff-border-hover); border-radius: var(--r-lg);
      padding: 20px 14px; text-align: center; cursor: pointer; background: var(--ff-bg);
      transition: all 0.15s;
      mat-icon { font-size: 28px; width: 28px; height: 28px; color: var(--ff-accent); }
      &--over, &:hover { border-color: var(--ff-accent); background: var(--ff-accent-light); }
      &__title { font-size: 13px; font-weight: 500; margin-top: 4px; }
      &__sub { font-size: 11.5px; color: var(--ff-text-tertiary); margin-top: 2px; }
    }
    .file-pills { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; margin-top: 10px; }
    .file-pill {
      display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px;
      border-radius: 12px; background: var(--ff-surface); border: 0.5px solid var(--ff-border);
      font-size: 11.5px;
      mat-icon { font-size: 13px; width: 13px; height: 13px; cursor: pointer; color: var(--ff-text-tertiary); }
    }
    .field-row { display: flex; gap: 12px; }
    .acl-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
    .inherit-toggle {
      display: inline-flex; align-items: center; gap: 6px; font-size: 12px;
      color: var(--ff-text-secondary); cursor: pointer;
    }
    .acl-box {
      padding: 12px; border-radius: var(--r-lg); border: 0.5px solid var(--ff-border);
      background: var(--ff-bg); display: flex; flex-direction: column; gap: 10px;
    }
    .vis-pills { display: flex; gap: 6px; flex-wrap: wrap; }
    .vis-pill {
      display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px;
      border-radius: var(--r-md); border: 0.5px solid var(--ff-border);
      background: var(--ff-surface); color: var(--ff-text-secondary);
      font-size: 12px; cursor: pointer; font-family: inherit;
      mat-icon { font-size: 14px; width: 14px; height: 14px; }
      &--on { border-color: var(--ff-accent-ring); background: var(--ff-accent-light); color: var(--ff-accent); font-weight: 500; }
    }
    .acl-section__label { font-size: 11px; font-weight: 600; text-transform: uppercase; color: var(--ff-text-tertiary); margin-bottom: 4px; }
    .chip-pool { display: flex; flex-wrap: wrap; gap: 6px; }
    .acl-chip {
      padding: 3px 9px; border-radius: 14px; border: 0.5px solid var(--ff-border);
      background: var(--ff-surface); color: var(--ff-text-secondary);
      font-size: 11.5px; cursor: pointer; font-family: inherit;
      &--on { background: var(--ff-accent-light); border-color: var(--ff-accent-ring); color: var(--ff-accent); font-weight: 500; }
    }
  `],
})
export class DocumentDialogComponent implements OnInit {
  form: FormGroup;
  isEdit: boolean;
  files: File[] = [];
  isDragOver = false;

  roles: Role[] = [];
  groups: UserGroup[] = [];
  members: TenantMember[] = [];

  selectedRoles: Set<string>;
  selectedGroups: Set<string>;
  selectedUsers: Set<string>;

  readonly visOptions: { value: KbVisibility; label: string; icon: string }[] = [
    { value: 'TENANT_PUBLIC', label: 'Workspace', icon: 'public' },
    { value: 'RESTRICTED', label: 'Restricted', icon: 'admin_panel_settings' },
    { value: 'PRIVATE', label: 'Private', icon: 'lock' },
  ];

  constructor(
    private fb: FormBuilder,
    private settingsService: SettingsService,
    private cdr: ChangeDetectorRef,
    public ref: MatDialogRef<DocumentDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: DocumentDialogData,
  ) {
    this.isEdit = data.mode === 'edit';
    this.files = data.initialFiles ? [...data.initialFiles] : [];
    const doc = data.document;
    const defaultCol = doc?.collectionId ?? data.defaultCollectionId ?? '';

    this.selectedRoles = new Set(doc?.allowedRoles ?? []);
    this.selectedGroups = new Set(doc?.allowedGroups ?? []);
    this.selectedUsers = new Set(doc?.allowedUsers ?? []);

    this.form = this.fb.group({
      title: [doc?.title ?? ''],
      collectionId: [defaultCol],
      status: [doc?.status ?? 'PUBLISHED', Validators.required],
      tagsText: [(doc?.tags ?? []).join(', ')],
      inheritCollectionAcl: [doc ? doc.inheritCollectionAcl : !!defaultCol],
      visibility: [doc?.visibility ?? 'PRIVATE'],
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

  onFileSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      this.files = [...this.files, ...Array.from(input.files)];
    }
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = false;
    const dropped = Array.from(event.dataTransfer?.files ?? []);
    if (dropped.length) this.files = [...this.files, ...dropped];
  }

  removeFile(index: number): void {
    this.files = this.files.filter((_, i) => i !== index);
  }

  roleIdOf(r: Role): string { return String(r.roleId ?? r.id); }
  memberIdOf(m: TenantMember): string { return String(m.userId ?? m.id); }
  toggle(set: Set<string>, id: string): void {
    if (set.has(id)) set.delete(id);
    else set.add(id);
  }

  get canSubmit(): boolean {
    if (this.isEdit) return this.form.valid;
    return this.files.length > 0 && this.form.valid;
  }

  submit(): void {
    if (!this.canSubmit) return;
    const v = this.form.value;
    const tags = (v.tagsText as string)
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    this.ref.close({
      files: this.files,
      title: v.title?.trim() || undefined,
      collectionId: v.collectionId || undefined,
      status: v.status as KbDocumentStatus,
      inheritCollectionAcl: !!v.collectionId && !!v.inheritCollectionAcl,
      visibility: v.visibility as KbVisibility,
      allowedRoles: Array.from(this.selectedRoles),
      allowedGroups: Array.from(this.selectedGroups),
      allowedUsers: Array.from(this.selectedUsers),
      tags,
    });
  }
}

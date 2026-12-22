import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { SettingsService } from '../services/settings.service';
import { Tenant } from '../settings.models';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-workspace',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule,
    MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
  ],
  templateUrl: './workspace.component.html',
  styleUrls: ['./workspace.component.scss'],
})
export class WorkspaceComponent implements OnInit {
  tenant: Tenant | null = null;
  loading = true;
  saving  = false;

  workspaceForm!: FormGroup;

  constructor(
    private fb: FormBuilder,
    private settingsService: SettingsService,
    private snackBar: MatSnackBar,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.workspaceForm = this.fb.group({
      name:    ['', [Validators.required, Validators.maxLength(80)]],
      slug:    ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
      website: [''],
    });

    this.loadTenant(this.authService.currentUser?.tenant?.tenantId);
  }

  private loadTenant(tenantId: string): void {
    this.loading = true;
    this.settingsService.getTenant(tenantId).subscribe({
      next: (t) => {
        this.tenant = t;
        this.workspaceForm.patchValue({
          name:    t.tenantName,
          slug:    t.slug,
          website: t.website ?? '',
        });
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Failed to load workspace info.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  save(): void {
    if (this.workspaceForm.invalid || this.saving) return;
    this.saving = true;
    const v = this.workspaceForm.value;
    this.settingsService.updateTenant(this.tenant?.tenantId || 'public', {
      tenantName: v.name.trim(),
    }).subscribe({
      next: (updated: any) => {
        this.tenant = updated;
        this.saving = false;
        this.snackBar.open('Workspace updated', undefined, { duration: 3000 });
      },
      error: (err) => {
        this.saving = false;
        const msg = err.status === 409
          ? 'That slug is already taken. Choose another.'
          : 'Failed to update workspace.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  planBadgeClass(plan: string): string {
    return {
      FREE: 'plan-badge--free',
      PRO: 'plan-badge--pro',
      ENTERPRISE: 'plan-badge--enterprise',
    }[plan] ?? 'plan-badge--free';
  }

  get f() { return this.workspaceForm.controls; }
}

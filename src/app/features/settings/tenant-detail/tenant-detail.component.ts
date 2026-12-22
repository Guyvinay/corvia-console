import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatMenuModule } from '@angular/material/menu';

import { TenantDetail, TenantPlan } from '../settings.models';
import { SettingsService } from '../services/settings.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-tenant-detail',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule,
    MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule, MatMenuModule,
  ],
  templateUrl: './tenant-detail.component.html',
  styleUrls: ['./tenant-detail.component.scss'],
})
export class TenantDetailComponent implements OnInit {
  tenant: TenantDetail | null = null;
  loading = true;
  editingContact = false;
  sendingReset = false;

  contactForm!: FormGroup;

  readonly plans: { value: TenantPlan; label: string; maxMembers: number; maxStorageMb: number }[] = [
    { value: 'FREE',       label: 'Free Tier',       maxMembers: 5,   maxStorageMb: 1024   },
    { value: 'PRO',        label: 'Pro Enterprise', maxMembers: 50,  maxStorageMb: 51200  },
    { value: 'ENTERPRISE', label: 'Enterprise Unlimited', maxMembers: 500, maxStorageMb: 512000 },
  ];

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private svc: SettingsService,
    private authService: AuthService,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.contactForm = this.fb.group({
      tenantName: ['', Validators.required],
      adminName:  ['', Validators.required],
      adminEmail: ['', [Validators.required, Validators.email]],
      adminPhone: [''],
    });

    const id = this.route.snapshot.paramMap.get('id')!;
    this.load(id);
  }

  private load(id: string): void {
    this.loading = true;
    this.svc.getTenantDetail(id).subscribe({
      next: t => {
        this.tenant = {
          ...t,
          plan: t.plan || 'ENTERPRISE',
          maxMembers: t.maxMembers || (t.plan === 'FREE' ? 5 : t.plan === 'PRO' ? 50 : 500),
          maxStorageMb: t.maxStorageMb || (t.plan === 'FREE' ? 1024 : t.plan === 'PRO' ? 51200 : 512000),
          ssoEnabled: t.ssoEnabled ?? true,
          webhooksEnabled: t.webhooksEnabled ?? true,
          auditLogsEnabled: t.auditLogsEnabled ?? true,
        };

        this.contactForm.patchValue({
          tenantName: this.tenant.tenantName,
          adminName:  this.tenant.adminName || this.tenant.tenantName,
          adminEmail: this.tenant.adminEmail || '',
          adminPhone: this.tenant.adminPhone || '',
        });

        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Failed to load tenant.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  saveContactInfo(): void {
    if (this.contactForm.invalid || !this.tenant) return;
    const v = this.contactForm.value;
    const payload = {
      ...this.tenant,
      tenantName: v.tenantName.trim(),
      adminName:  v.adminName.trim(),
      adminEmail: v.adminEmail.trim().toLowerCase(),
      adminPhone: v.adminPhone?.trim() || undefined,
    };

    this.svc.updateTenant(this.tenant.tenantId, payload).subscribe({
      next: (updated: any) => {
        this.tenant = { ...this.tenant!, ...updated };
        this.editingContact = false;
        this.snackBar.open('Tenant contact info updated successfully', undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to update tenant details.', 'Dismiss', { duration: 4000 }),
    });
  }

  changePlan(planItem: typeof this.plans[0]): void {
    if (!this.tenant) return;
    const payload = {
      ...this.tenant,
      plan: planItem.value,
      maxMembers: planItem.maxMembers,
      maxStorageMb: planItem.maxStorageMb,
    };

    this.svc.updateTenant(this.tenant.tenantId, payload).subscribe({
      next: (updated: any) => {
        this.tenant = { ...this.tenant!, ...updated, plan: planItem.value };
        this.snackBar.open(`Tenant plan upgraded to ${planItem.label}`, undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to change plan.', 'Dismiss', { duration: 4000 }),
    });
  }

  toggleFeature(feature: 'ssoEnabled' | 'webhooksEnabled' | 'auditLogsEnabled'): void {
    if (!this.tenant) return;
    const currentVal = !!this.tenant[feature];
    const payload = {
      ...this.tenant,
      [feature]: !currentVal,
    };

    this.svc.updateTenant(this.tenant.tenantId, payload).subscribe({
      next: (updated: any) => {
        this.tenant = { ...this.tenant!, [feature]: !currentVal };
        this.snackBar.open('Feature entitlement updated', undefined, { duration: 2500 });
      },
      error: () => this.snackBar.open('Failed to update feature entitlement.', 'Dismiss', { duration: 4000 }),
    });
  }

  sendAdminResetEmail(): void {
    if (!this.tenant?.adminEmail || this.sendingReset) return;
    this.sendingReset = true;
    this.authService.requestPasswordReset(this.tenant.adminEmail).subscribe({
      next: (res) => {
        this.sendingReset = false;
        const msg = res?.data || res?.message || `Password reset link & code sent to ${this.tenant?.adminEmail}`;
        this.snackBar.open(msg, 'OK', { duration: 6000 });
      },
      error: (err) => {
        this.sendingReset = false;
        const msg = err?.error?.errorMsg || err?.error?.message || 'Failed to send reset email.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  suspend(): void {
    if (!this.tenant) return;
    this.svc.suspendTenant(this.tenant.tenantId).subscribe({
      next: () => { this.tenant = { ...this.tenant!, tenantActive: false }; this.snackBar.open('Tenant deactivated', undefined, { duration: 3000 }); },
      error: () => this.snackBar.open('Failed.', 'Dismiss', { duration: 4000 }),
    });
  }

  reactivate(): void {
    if (!this.tenant) return;
    this.svc.reactivateTenant(this.tenant.tenantId).subscribe({
      next: () => { this.tenant = { ...this.tenant!, tenantActive: true }; this.snackBar.open('Tenant activated', undefined, { duration: 3000 }); },
      error: () => this.snackBar.open('Failed.', 'Dismiss', { duration: 4000 }),
    });
  }

  deleteTenant(): void {
    if (!this.tenant) return;
    if (confirm(`Are you sure you want to delete tenant "${this.tenant.tenantName}"?`)) {
      this.svc.deleteTenant(this.tenant.tenantId).subscribe({
        next: () => {
          this.snackBar.open('Tenant deleted', undefined, { duration: 3000 });
          this.goBack();
        },
        error: () => this.snackBar.open('Failed to delete tenant.', 'Dismiss', { duration: 4000 }),
      });
    }
  }

  goBack(): void { this.router.navigate(['/settings/tenants']); }
}
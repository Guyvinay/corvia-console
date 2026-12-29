import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatMenuModule } from '@angular/material/menu';

import { TenantDetail, TenantOverview, TenantPlan } from '../settings.models';
import { SettingsService } from '../services/settings.service';
import { AuthService } from '../../../core/services/auth.service';
import { DashboardService } from '../../dashboard/services/dashboard.service';
import { AiKpiSummary } from '../../dashboard/dashboard.models';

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
  resyncing = false;

  // Read-only observability widgets (loaded independently)
  overview: TenantOverview | null = null;
  overviewLoading = true;
  overviewError = false;

  aiKpis: AiKpiSummary | null = null;
  aiLoading = true;
  aiUnavailable = false;

  readonly schemaServices = [
    { name: 'Auth Server',   detail: 'Shared DB (tenant_id isolation)',   icon: 'shield' },
    { name: 'AI Server',     detail: 'Dedicated schema + pgvector RAG',   icon: 'auto_awesome' },
    { name: 'Notifications', detail: 'Dedicated schema (email/templates)', icon: 'mail' },
    { name: 'URL Shortener', detail: 'Dedicated schema (links/clicks)',   icon: 'link' },
    { name: 'Integration',   detail: 'Dedicated schema (webhooks/sync)',  icon: 'hub' },
  ];

  contactForm!: FormGroup;

  readonly plans: { value: TenantPlan; label: string; maxMembers: number; maxStorageMb: number }[] = [
    { value: 'FREE',       label: 'Free Tier',            maxMembers: 5,   maxStorageMb: 1024   },
    { value: 'PRO',        label: 'Pro Enterprise',       maxMembers: 50,  maxStorageMb: 51200  },
    { value: 'ENTERPRISE', label: 'Enterprise Unlimited', maxMembers: 500, maxStorageMb: 512000 },
  ];

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private svc: SettingsService,
    private dashboardSvc: DashboardService,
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

  get isPlatformTenant(): boolean {
    return (this.tenant?.tenantId || '').toLowerCase() === 'public';
  }

  get seatUsagePct(): number {
    const max = this.overview?.maxMembers || this.tenant?.maxMembers || 0;
    const used = this.overview?.totalUsers ?? 0;
    if (max <= 0) return 0;
    return Math.min(100, Math.round((used / max) * 100));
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
        this.loadOverview(this.tenant.tenantId);
        this.loadAiSnapshot(this.tenant.tenantId);
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Failed to load tenant.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  private loadOverview(tenantId: string): void {
    this.overviewLoading = true;
    this.overviewError = false;
    this.svc.getTenantOverview(tenantId).subscribe({
      next: ov => {
        this.overview = ov;
        this.overviewLoading = false;
      },
      error: () => {
        this.overviewError = true;
        this.overviewLoading = false;
      },
    });
  }

  private loadAiSnapshot(tenantId: string): void {
    this.aiLoading = true;
    this.aiUnavailable = false;
    this.dashboardSvc.getKpisWidget('30d', tenantId).subscribe({
      next: kpis => {
        this.aiKpis = kpis;
        this.aiLoading = false;
      },
      error: () => {
        this.aiUnavailable = true;
        this.aiLoading = false;
      },
    });
  }

  resyncSchemas(): void {
    if (!this.tenant || this.resyncing) return;
    this.resyncing = true;
    this.svc.reprovisionTenant(this.tenant.tenantId).subscribe({
      next: () => {
        this.resyncing = false;
        this.snackBar.open(`Schema re-sync triggered for "${this.tenant!.tenantId}".`, 'OK', { duration: 4000 });
      },
      error: () => {
        this.resyncing = false;
        this.snackBar.open('Failed to trigger schema re-sync.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  openMembers(): void {
    if (!this.tenant) return;
    this.router.navigate(['/settings/members'], { queryParams: { tenantId: this.tenant.tenantId } });
  }

  openAiDashboard(): void {
    if (!this.tenant) return;
    this.router.navigate(['/home'], { queryParams: { tenant: this.tenant.tenantId } });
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
        if (this.overview) {
          this.overview = { ...this.overview, plan: planItem.value, maxMembers: planItem.maxMembers, maxStorageMb: planItem.maxStorageMb };
        }
        this.snackBar.open(`Tenant plan updated to ${planItem.label}`, undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to change plan.', 'Dismiss', { duration: 4000 }),
    });
  }

  sendAdminResetEmail(): void {
    if (!this.tenant?.adminEmail || this.sendingReset) return;
    this.sendingReset = true;
    this.authService.requestPasswordReset(this.tenant.adminEmail).subscribe({
      next: (res) => {
        this.sendingReset = false;
        const fallback = `Password reset email queued for ${this.tenant?.adminEmail}. Check Settings → Email Providers → Delivery Logs if not received.`;
        const msg = res?.data || res?.message || fallback;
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
    if (!this.tenant || this.isPlatformTenant) return;
    this.svc.suspendTenant(this.tenant.tenantId, this.tenant).subscribe({
      next: () => { this.tenant = { ...this.tenant!, tenantActive: false }; this.snackBar.open('Tenant deactivated', undefined, { duration: 3000 }); },
      error: () => this.snackBar.open('Failed to deactivate tenant.', 'Dismiss', { duration: 4000 }),
    });
  }

  reactivate(): void {
    if (!this.tenant) return;
    this.svc.reactivateTenant(this.tenant.tenantId, this.tenant).subscribe({
      next: () => { this.tenant = { ...this.tenant!, tenantActive: true }; this.snackBar.open('Tenant activated', undefined, { duration: 3000 }); },
      error: () => this.snackBar.open('Failed to activate tenant.', 'Dismiss', { duration: 4000 }),
    });
  }

  deleteTenant(): void {
    if (!this.tenant || this.isPlatformTenant) return;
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

  formatNumber(n: number | undefined | null): string {
    const val = n ?? 0;
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
    return String(val);
  }

  goBack(): void { this.router.navigate(['/settings/tenants']); }
}

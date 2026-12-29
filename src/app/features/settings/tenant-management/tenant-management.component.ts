import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDividerModule } from '@angular/material/divider';
import { debounceTime, distinctUntilChanged } from 'rxjs';

import { SettingsService } from '../services/settings.service';
import { TenantSummary, TenantStatus, TenantPlan } from '../settings.models';

type FilterKey = 'ALL' | TenantStatus;
type TabKey    = 'tenants' | 'requests';
type ReqFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface TenantRegistrationRequest {
  id:                 number;
  organizationName:   string;
  slug:               string;
  contactName:        string;
  contactEmail:       string;
  contactPhone?:      string;
  website?:           string;
  plan?:              'FREE' | 'PRO' | 'ENTERPRISE' | string;
  description?:       string;
  status:             'PENDING' | 'APPROVED' | 'REJECTED';
  requestedAt:        number;
  reviewedAt?:        number;
  reviewedBy?:        string;
  reviewComments?:    string;
  provisioningStatus: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  provisioningError?: string;
}

@Component({
  selector: 'app-tenant-management',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule,
    MatIconModule, MatButtonModule, MatMenuModule,
    MatProgressSpinnerModule, MatSnackBarModule, MatDividerModule,
  ],
  templateUrl: './tenant-management.component.html',
  styleUrls: ['./tenant-management.component.scss'],
})
export class TenantManagementComponent implements OnInit {

  activeTab: TabKey = 'tenants';

  // ── Tenant list ────────────────────────────────────────────────────────────
  tenants:      TenantSummary[] = [];
  filtered:     TenantSummary[] = [];
  loading       = true;
  activeFilter: FilterKey = 'ALL';
  searchControl = new FormControl('');
  resyncingIds  = new Set<string>();

  readonly tenantFilters: { key: FilterKey; label: string }[] = [
    { key: 'ALL',      label: 'All'      },
    { key: 'ACTIVE',   label: 'Active'   },
    { key: 'INACTIVE', label: 'Inactive' },
  ];

  // ── Requests list ──────────────────────────────────────────────────────────
  requests:        TenantRegistrationRequest[] = [];
  filteredReqs:    TenantRegistrationRequest[] = [];
  loadingReqs      = false;
  activeReqFilter: ReqFilter = 'PENDING';
  reqSearchCtrl    = new FormControl('');

  readonly reqFilters: { key: ReqFilter; label: string }[] = [
    { key: 'PENDING',  label: 'Pending'  },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
    { key: 'ALL',      label: 'All'      },
  ];

  // ── Approve confirmation modal ─────────────────────────────────────────────
  approvingTarget: TenantRegistrationRequest | null = null;
  approvingIds = new Set<number>();

  // ── Reject modal ───────────────────────────────────────────────────────────
  rejectingTarget: TenantRegistrationRequest | null = null;
  rejectComment    = new FormControl('', [Validators.required, Validators.minLength(5)]);
  submittingReject = false;

  // ── Create Tenant drawer ───────────────────────────────────────────────────
  showCreateDrawer = false;
  creatingTenant   = false;
  slugPreview      = '';
  slugValid        = false;

  createTenantForm = new FormGroup({
    organizationName: new FormControl('', [Validators.required, Validators.minLength(3)]),
    adminName:        new FormControl('', Validators.required),
    adminEmail:       new FormControl('', [Validators.required, Validators.email]),
    adminPassword:    new FormControl('', [Validators.required, Validators.minLength(8)]),
  });

  get ct() { return this.createTenantForm.controls; }

  constructor(
    private svc: SettingsService,
    private router: Router,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.loadTenants();
    this.loadRequests();

    this.searchControl.valueChanges
      .pipe(debounceTime(200), distinctUntilChanged())
      .subscribe(() => this.applyTenantFilter());

    this.reqSearchCtrl.valueChanges
      .pipe(debounceTime(200), distinctUntilChanged())
      .subscribe(() => this.applyReqFilter());

    this.ct['organizationName'].valueChanges.subscribe(val => {
      this.slugPreview = this.normalizeSlug(val ?? '');
      this.slugValid = /^[a-z][a-z0-9_]{2,39}$/.test(this.slugPreview) && this.slugPreview !== 'public';
    });
  }

  switchTab(tab: TabKey): void {
    this.activeTab = tab;
  }

  // ── Tenant list logic ──────────────────────────────────────────────────────

  loadTenants(): void {
    this.loading = true;
    this.svc.getAllTenants().subscribe({
      next: t => {
        this.tenants = t || [];
        this.applyTenantFilter();
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Failed to load tenants.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  private applyTenantFilter(): void {
    const q = (this.searchControl.value ?? '').toLowerCase().trim();
    this.filtered = this.tenants
      .filter(t => {
        if (this.activeFilter === 'ACTIVE') return t.tenantActive;
        if (this.activeFilter === 'INACTIVE' || this.activeFilter === 'SUSPENDED') return !t.tenantActive;
        return true;
      })
      .filter(t => !q
        || t.tenantName.toLowerCase().includes(q)
        || t.tenantId.toLowerCase().includes(q)
        || (t.adminEmail ?? '').toLowerCase().includes(q)
        || (t.adminName ?? '').toLowerCase().includes(q));
  }

  setFilter(f: FilterKey): void { this.activeFilter = f; this.applyTenantFilter(); }

  openDetail(t: TenantSummary): void { this.router.navigate(['/settings/tenants', t.tenantId]); }

  openMembers(t: TenantSummary, e: MouseEvent): void {
    e.stopPropagation();
    this.router.navigate(['/settings/members'], { queryParams: { tenantId: t.tenantId } });
  }

  openAiMetrics(t: TenantSummary, e: MouseEvent): void {
    e.stopPropagation();
    this.router.navigate(['/home'], { queryParams: { tenant: t.tenantId } });
  }

  resyncSchemas(t: TenantSummary, e: MouseEvent): void {
    e.stopPropagation();
    if (this.resyncingIds.has(t.tenantId)) return;
    this.resyncingIds.add(t.tenantId);
    this.svc.reprovisionTenant(t.tenantId).subscribe({
      next: () => {
        this.resyncingIds.delete(t.tenantId);
        this.snackBar.open(`Schema re-sync triggered for "${t.tenantName}".`, 'OK', { duration: 4000 });
      },
      error: () => {
        this.resyncingIds.delete(t.tenantId);
        this.snackBar.open('Schema re-sync failed.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  suspend(t: TenantSummary, e: MouseEvent): void {
    e.stopPropagation();
    this.svc.suspendTenant(t.tenantId, t).subscribe({
      next: () => { this.loadTenants(); this.snackBar.open(`"${t.tenantName}" deactivated`, undefined, { duration: 3000 }); },
      error: () => this.snackBar.open('Failed to deactivate tenant.', 'Dismiss', { duration: 4000 }),
    });
  }

  reactivate(t: TenantSummary, e: MouseEvent): void {
    e.stopPropagation();
    this.svc.reactivateTenant(t.tenantId, t).subscribe({
      next: () => { this.loadTenants(); this.snackBar.open(`"${t.tenantName}" activated`, undefined, { duration: 3000 }); },
      error: () => this.snackBar.open('Failed to activate tenant.', 'Dismiss', { duration: 4000 }),
    });
  }

  deleteTenant(t: TenantSummary, e: MouseEvent): void {
    e.stopPropagation();
    if (this.isPlatform(t)) return;
    if (!confirm(`Delete tenant "${t.tenantName}" (${t.tenantId})? This cannot be undone.`)) return;
    this.svc.deleteTenant(t.tenantId).subscribe({
      next: () => { this.loadTenants(); this.snackBar.open(`"${t.tenantName}" deleted`, undefined, { duration: 3000 }); },
      error: (err) => this.snackBar.open(err?.error?.message || 'Failed to delete tenant.', 'Dismiss', { duration: 4000 }),
    });
  }

  // ── Requests logic ─────────────────────────────────────────────────────────

  loadRequests(): void {
    this.loadingReqs = true;
    this.svc.getTenantRegistrationRequests().subscribe({
      next: (r: any) => {
        this.requests = (r || []).map((item: any) => ({
          ...item,
          provisioningStatus: item.provisioningStatus || 'NOT_STARTED',
        }));
        this.applyReqFilter();
        this.loadingReqs = false;
      },
      error: () => {
        this.loadingReqs = false;
      },
    });
  }

  private applyReqFilter(): void {
    const q = (this.reqSearchCtrl.value ?? '').toLowerCase().trim();
    this.filteredReqs = this.requests
      .filter(r => this.activeReqFilter === 'ALL' || r.status === this.activeReqFilter)
      .filter(r => !q
        || r.organizationName.toLowerCase().includes(q)
        || (r.slug || '').toLowerCase().includes(q)
        || r.contactEmail.toLowerCase().includes(q));
  }

  setReqFilter(f: ReqFilter): void { this.activeReqFilter = f; this.applyReqFilter(); }

  openApproveModal(r: TenantRegistrationRequest): void {
    this.approvingTarget = r;
  }

  cancelApprove(): void {
    this.approvingTarget = null;
  }

  confirmApprove(): void {
    const r = this.approvingTarget;
    if (!r || this.approvingIds.has(r.id)) return;
    this.approvingIds.add(r.id);
    this.svc.approveRequest(r.id).subscribe({
      next: () => {
        this.approvingIds.delete(r.id);
        this.approvingTarget = null;
        this.snackBar.open(`"${r.organizationName}" approved — schema & admin account provisioned.`, 'OK', { duration: 5000 });
        this.loadRequests();
        this.loadTenants();
      },
      error: (err) => {
        this.approvingIds.delete(r.id);
        this.approvingTarget = null;
        const msg = err?.error?.message || err?.error?.errorMsg || 'Provisioning failed. Check request status & logs.';
        this.snackBar.open(msg, 'Dismiss', { duration: 6000 });
        this.loadRequests();
      },
    });
  }

  openRejectModal(r: TenantRegistrationRequest): void {
    this.rejectingTarget = r;
    this.rejectComment.reset('');
  }

  cancelReject(): void {
    this.rejectingTarget = null;
    this.rejectComment.reset('');
  }

  confirmReject(): void {
    const r = this.rejectingTarget;
    if (!r || this.rejectComment.invalid || this.submittingReject) return;
    this.submittingReject = true;
    this.svc.rejectRequest(r.id, this.rejectComment.value!.trim()).subscribe({
      next: () => {
        this.submittingReject = false;
        this.rejectingTarget = null;
        this.snackBar.open(`"${r.organizationName}" request rejected.`, undefined, { duration: 3000 });
        this.loadRequests();
      },
      error: () => {
        this.submittingReject = false;
        this.snackBar.open('Rejection failed.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  // ── Create Tenant drawer ───────────────────────────────────────────────────

  openCreateDrawer(): void {
    this.showCreateDrawer = true;
    this.createTenantForm.reset();
    this.slugPreview = '';
    this.slugValid = false;
  }

  closeCreateDrawer(): void {
    this.showCreateDrawer = false;
    this.createTenantForm.reset();
    this.slugPreview = '';
    this.slugValid = false;
  }

  submitCreateTenant(): void {
    if (this.createTenantForm.invalid || !this.slugValid || this.creatingTenant) return;
    this.creatingTenant = true;
    const v = this.createTenantForm.value;
    this.svc.setupTenant({
      tenantName:    this.slugPreview,
      name:          v.adminName!.trim(),
      adminEmail:    v.adminEmail!.trim().toLowerCase(),
      adminPassword: v.adminPassword!,
    }).subscribe({
      next: () => {
        this.creatingTenant = false;
        this.snackBar.open(`Tenant "${this.slugPreview}" created & provisioning started.`, 'OK', { duration: 5000 });
        this.closeCreateDrawer();
        this.loadTenants();
      },
      error: (err) => {
        this.creatingTenant = false;
        const msg = err?.error?.message || err?.error?.errorMsg || 'Failed to create tenant.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  normalizeSlug(raw: string): string {
    return raw.trim()
      .toLowerCase()
      .replace(/[-\s]+/g, '_')
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 40);
  }

  isPlatform(t: TenantSummary): boolean {
    return (t.tenantId || '').toLowerCase() === 'public';
  }

  planClass(p?: string): string {
    return ({ FREE: 'plan--free', PRO: 'plan--pro', ENTERPRISE: 'plan--enterprise' } as any)[(p || 'FREE').toUpperCase()] ?? 'plan--free';
  }

  reqStatusClass(s: string): string {
    return ({ PENDING: 'req-badge--pending', APPROVED: 'req-badge--approved', REJECTED: 'req-badge--rejected' } as any)[s] ?? '';
  }

  provStatusClass(s: string): string {
    return ({
      NOT_STARTED: 'prov-chip--idle',
      IN_PROGRESS: 'prov-chip--running',
      COMPLETED:   'prov-chip--done',
      FAILED:      'prov-chip--failed',
    } as any)[s] ?? 'prov-chip--idle';
  }

  provLabel(s: string): string {
    return ({
      NOT_STARTED: 'Not started',
      IN_PROGRESS: 'Provisioning…',
      COMPLETED:   'Provisioned',
      FAILED:      'Failed',
    } as any)[s] ?? s;
  }

  get totalTenantsCount(): number { return this.tenants.length; }
  get activeTenantsCount(): number { return this.tenants.filter(t => t.tenantActive).length; }
  get pendingReqCount(): number { return this.requests.filter(r => r.status === 'PENDING').length; }
  get failedProvCount(): number {
    return this.requests.filter(r => r.provisioningStatus === 'FAILED' || r.provisioningStatus === 'IN_PROGRESS').length;
  }

  trackById(_: number, t: TenantSummary): string { return t.tenantId; }
  trackByReqId(_: number, r: TenantRegistrationRequest): number { return r.id; }
}

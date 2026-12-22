import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl, FormGroup, Validators, AbstractControl, ValidationErrors, AsyncValidatorFn } from '@angular/forms';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDividerModule } from '@angular/material/divider';
import { debounceTime, distinctUntilChanged, map, switchMap, catchError, of, timer } from 'rxjs';

import { SettingsService } from '../services/settings.service';
import { TenantSummary, TenantStatus, TenantPlan } from '../settings.models';

// ── Types ─────────────────────────────────────────────────────────────────────

type FilterKey   = 'ALL' | TenantStatus;
type TabKey      = 'tenants' | 'requests';
type ReqFilter   = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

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

// ── Component ─────────────────────────────────────────────────────────────────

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

  // ── Tab state ──────────────────────────────────────────────────────────────
  activeTab: TabKey = 'tenants';

  // ── Tenant list ────────────────────────────────────────────────────────────
  tenants:       TenantSummary[] = [];
  filtered:      TenantSummary[] = [];
  loading        = true;
  activeFilter: FilterKey = 'ALL';
  searchControl  = new FormControl('');

  readonly tenantFilters: { key: FilterKey; label: string }[] = [
    { key: 'ALL',       label: 'All'       },
    { key: 'ACTIVE',    label: 'Active'    },
    { key: 'INACTIVE',  label: 'Inactive'  },
  ];

  // ── Requests list ──────────────────────────────────────────────────────────
  requests:        TenantRegistrationRequest[] = [];
  filteredReqs:    TenantRegistrationRequest[] = [];
  loadingReqs      = false;
  activeReqFilter: ReqFilter = 'ALL';
  reqSearchCtrl    = new FormControl('');

  readonly reqFilters: { key: ReqFilter; label: string }[] = [
    { key: 'ALL',      label: 'All'      },
    { key: 'PENDING',  label: 'Pending'  },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
  ];

  // ── Reject dialog ──────────────────────────────────────────────────────────
  rejectingId:      number | null = null;
  rejectComment     = new FormControl('', Validators.required);
  submittingReject  = false;

  // ── Approve in-flight set ──────────────────────────────────────────────────
  approvingIds = new Set<number>();

  // ── Request form (inline panel) ────────────────────────────────────────────
  showRequestForm  = false;
  requestingTenant = false;

  tenantForm = new FormGroup({
    organizationName: new FormControl('', Validators.required),
    contactName:  new FormControl('', Validators.required),
    contactEmail: new FormControl('', [Validators.required, Validators.email]),
    contactPhone: new FormControl(''),
    description:  new FormControl(''),
  });

  get t() { return this.tenantForm.controls; }

  // ── Filters ────────────────────────────────────────────────────────────────

  readonly filters = this.tenantFilters; // alias for template backward-compat

  constructor(
    private svc: SettingsService,
    private router: Router,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.loadTenants();
    this.searchControl.valueChanges
      .pipe(debounceTime(250), distinctUntilChanged())
      .subscribe(() => this.applyTenantFilter());

    this.reqSearchCtrl.valueChanges
      .pipe(debounceTime(250), distinctUntilChanged())
      .subscribe(() => this.applyReqFilter());
  }

  // ── Tab switching ──────────────────────────────────────────────────────────

  switchTab(tab: TabKey): void {
    this.activeTab = tab;
    if (tab === 'requests' && this.requests.length === 0 && !this.loadingReqs) {
      this.loadRequests();
    }
  }

  // ── Tenant list logic ──────────────────────────────────────────────────────

  private loadTenants(): void {
    this.loading = true;
    this.svc.getAllTenants().subscribe({
      next: t => { this.tenants = t; this.applyTenantFilter(); this.loading = false; },
      error: () => { this.loading = false; this.snackBar.open('Failed to load tenants.', 'Dismiss', { duration: 4000 }); },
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

  suspend(t: TenantSummary, e: MouseEvent): void {
    e.stopPropagation();
    this.svc.suspendTenant(t.tenantId).subscribe({
      next: () => { this.loadTenants(); this.snackBar.open(`"${t.tenantName}" suspended`, undefined, { duration: 3000 }); },
      error: () => this.snackBar.open('Failed.', 'Dismiss', { duration: 4000 }),
    });
  }

  reactivate(t: TenantSummary, e: MouseEvent): void {
    e.stopPropagation();
    this.svc.reactivateTenant(t.tenantId).subscribe({
      next: () => { this.loadTenants(); this.snackBar.open(`"${t.tenantName}" reactivated`, undefined, { duration: 3000 }); },
      error: () => this.snackBar.open('Failed.', 'Dismiss', { duration: 4000 }),
    });
  }

  deleteTenant(t: TenantSummary, e: MouseEvent): void {
    e.stopPropagation();
    this.svc.deleteTenant(t.tenantId).subscribe({
      next: () => { this.loadTenants(); this.snackBar.open(`"${t.tenantName}" deleted`, undefined, { duration: 3000 }); },
      error: () => this.snackBar.open('Failed.', 'Dismiss', { duration: 4000 }),
    });
  }

  // ── Requests logic ─────────────────────────────────────────────────────────

  private loadRequests(): void {
    this.loadingReqs = true;
    this.svc.getTenantRegistrationRequests().subscribe({
      next: r => { this.requests = r; this.applyReqFilter(); this.loadingReqs = false; },
      error: () => { this.loadingReqs = false; this.snackBar.open('Failed to load requests.', 'Dismiss', { duration: 4000 }); },
    });
  }

  private applyReqFilter(): void {
    const q = (this.reqSearchCtrl.value ?? '').toLowerCase().trim();
    this.filteredReqs = this.requests
      .filter(r => this.activeReqFilter === 'ALL' || r.status === this.activeReqFilter)
      .filter(r => !q
        || r.organizationName.toLowerCase().includes(q)
        || r.slug.toLowerCase().includes(q)
        || r.contactEmail.toLowerCase().includes(q));
  }

  setReqFilter(f: ReqFilter): void { this.activeReqFilter = f; this.applyReqFilter(); }

  approveRequest(r: TenantRegistrationRequest): void {
    this.approvingIds.add(r.id);
    this.svc.approveRequest(r.id).subscribe({
      next: () => {
        this.approvingIds.delete(r.id);
        this.snackBar.open(`"${r.organizationName}" approved — tenant is being provisioned.`, undefined, { duration: 4000 });
        this.loadRequests();
      },
      error: () => {
        this.approvingIds.delete(r.id);
        this.snackBar.open('Approval failed.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  openReject(r: TenantRegistrationRequest): void {
    this.rejectingId = r.id;
    this.rejectComment.reset('');
  }

  cancelReject(): void { this.rejectingId = null; }

  submitReject(r: TenantRegistrationRequest): void {
    if (this.rejectComment.invalid || this.submittingReject) return;
    this.submittingReject = true;
    this.svc.rejectRequest(r.id, this.rejectComment.value!).subscribe({
      next: () => {
        this.submittingReject = false;
        this.rejectingId = null;
        this.snackBar.open(`"${r.organizationName}" request rejected.`, undefined, { duration: 3000 });
        this.loadRequests();
      },
      error: () => {
        this.submittingReject = false;
        this.snackBar.open('Rejection failed.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  // ── Request form ───────────────────────────────────────────────────────────

  openRequestForm(): void {
    this.showRequestForm = true;
    this.tenantForm.reset();
  }

  closeRequestForm(): void {
    this.showRequestForm = false;
    this.tenantForm.reset();
  }

  requestTenant(): void {
    if (this.tenantForm.invalid || this.requestingTenant) return;
    this.requestingTenant = true;
    const v = this.tenantForm.value;
    const orgName = v.organizationName!.trim();
    const generatedSlug = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    this.svc.requestTenant({
      organizationName: orgName,
      slug:             generatedSlug,
      contactName:      v.contactName!.trim(),
      contactEmail:     v.contactEmail!.trim().toLowerCase(),
      contactPhone:     v.contactPhone?.trim() || undefined,
      description:      v.description?.trim() || undefined,
    }).subscribe({
      next: () => {
        this.requestingTenant = false;
        this.snackBar.open('Tenant request submitted successfully.', undefined, { duration: 5000 });
        this.closeRequestForm();
        // Refresh requests list if it was loaded
        if (this.requests.length > 0) this.loadRequests();
      },
      error: (err: any) => {
        this.requestingTenant = false;
        const msg = err.status === 409 ? 'That slug is already taken.' : 'Request failed. Please try again.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  // ── Slug async validator ───────────────────────────────────────────────────

  private slugAvailabilityValidator(): AsyncValidatorFn {
    return (control: AbstractControl) => {
      if (!control.value || control.value.length < 2) return of(null);
      return timer(400).pipe(
        switchMap(() => this.svc.checkSlugAvailability(control.value).pipe(
          map(available => available ? null : { taken: true }),
          catchError(() => of(null)),
        )),
      );
    };
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  statusClass(s: TenantStatus): string {
    return ({ ACTIVE: 'badge--active', PENDING: 'badge--pending', SUSPENDED: 'badge--suspended', INACTIVE: 'badge--inactive' } as any)[s] ?? '';
  }

  planClass(p: TenantPlan): string {
    return ({ FREE: 'plan--free', PRO: 'plan--pro', ENTERPRISE: 'plan--enterprise' } as any)[p] ?? '';
  }

  reqStatusClass(s: string): string {
    return ({ PENDING: 'req-badge--pending', APPROVED: 'req-badge--approved', REJECTED: 'req-badge--rejected' } as any)[s] ?? '';
  }

  provStatusClass(s: string): string {
    return ({
      NOT_STARTED:  'prov--idle',
      IN_PROGRESS:  'prov--running',
      COMPLETED:    'prov--done',
      FAILED:       'prov--failed',
    } as any)[s] ?? '';
  }

  provLabel(s: string): string {
    return ({ NOT_STARTED: 'Not started', IN_PROGRESS: 'Provisioning…', COMPLETED: 'Provisioned', FAILED: 'Failed' } as any)[s] ?? s;
  }

  get totalTenantsCount(): number { return this.tenants.length; }
  get activeTenantsCount(): number { return this.tenants.filter(t => t.tenantActive).length; }
  get inactiveTenantsCount(): number { return this.tenants.filter(t => !t.tenantActive).length; }
  get pendingCount(): number { return this.tenants.filter(t => !t.tenantActive).length; }
  get pendingReqCount(): number { return this.requests.filter(r => r.status === 'PENDING').length; }

  trackById(_: number, t: { tenantId?: string; id?: number }): string | number {
    return t.tenantId ?? t.id ?? _;
  }

  trackByReqId(_: number, r: TenantRegistrationRequest): number { return r.id; }
}
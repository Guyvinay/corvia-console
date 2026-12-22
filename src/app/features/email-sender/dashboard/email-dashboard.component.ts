import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { interval, Subscription } from 'rxjs';
import { switchMap, startWith } from 'rxjs/operators';

import { EmailSenderService } from '../services/email-sender.service';
import { Campaign, EmailStats } from '../email-sender.models';
import { EmailRestrictionsDialogComponent } from '../settings/email-restrictions-dialog.component';
import { SendSingleEmailDialogComponent } from '../send-single-email-dialog.component';
import { SendAllEligibleDialogComponent, SendAllEligibleDialogResult } from './send-all-eligible-dialog.component';

@Component({
  selector: 'app-email-dashboard',
  standalone: true,
  imports: [
    CommonModule, MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatMenuModule, MatSnackBarModule, MatDialogModule,
    SendSingleEmailDialogComponent, SendAllEligibleDialogComponent
  ],
  templateUrl: './email-dashboard.component.html',
  styleUrls: ['./email-dashboard.component.scss'],
})
export class EmailDashboardComponent implements OnInit, OnDestroy {
  stats: EmailStats | null = null;
  campaigns: Campaign[]   = [];
  eligibleCount           = 0;
  loadingStats            = true;
  loadingCampaigns        = true;
  sendingFromElastic      = false;

  private pollSub?: Subscription;

  constructor(
    private svc: EmailSenderService,
    private router: Router,
    private snackBar: MatSnackBar,
    private dialog: MatDialog,
  ) {}

  ngOnInit(): void {
    this.loadStats();
    this.loadCampaigns();
    // Poll eligible count every 60s
    this.pollSub = interval(60_000).pipe(startWith(0),
      switchMap(() => this.svc.getEligibleCount())
    ).subscribe({ next: n => this.eligibleCount = n });
  }

  ngOnDestroy(): void { this.pollSub?.unsubscribe(); }

  private loadStats(): void {
    this.svc.getStats().subscribe({
      next: s => { this.stats = s.data; this.loadingStats = false; },
      error: () => this.loadingStats = false,
    });
  }

  private loadCampaigns(): void {
    this.svc.getCampaigns().subscribe({
      next: c => { this.campaigns = c.data.content; this.loadingCampaigns = false; },
      error: () => this.loadingCampaigns = false,
    });
  }

  refreshEligibleCount(): void {
    this.svc.getEligibleCount().subscribe({ next: n => this.eligibleCount = n });
  }

  openRestrictions(): void {
    const dialogRef = this.dialog.open(EmailRestrictionsDialogComponent, { width: '520px' });
    dialogRef.afterClosed().subscribe(() => {
      this.refreshEligibleCount();
    });
  }

  selectedCampaignIds = new Set<string>();

  toggleSelectAll(): void {
    if (this.isAllSelected) {
      this.selectedCampaignIds.clear();
    } else {
      this.campaigns.forEach(c => this.selectedCampaignIds.add(c.id));
    }
  }

  toggleSelect(id: string, event?: Event): void {
    if (event) event.stopPropagation();
    if (this.selectedCampaignIds.has(id)) {
      this.selectedCampaignIds.delete(id);
    } else {
      this.selectedCampaignIds.add(id);
    }
  }

  get isAllSelected(): boolean {
    return this.campaigns.length > 0 && this.selectedCampaignIds.size === this.campaigns.length;
  }

  deleteCampaign(c: Campaign, event?: Event): void {
    if (event) event.stopPropagation();
    if (!confirm(`Are you sure you want to delete campaign "${c.name}"?`)) return;

    this.svc.deleteCampaign(c.id).subscribe({
      next: () => {
        this.snackBar.open('Campaign deleted', 'Dismiss', { duration: 3000 });
        this.selectedCampaignIds.delete(c.id);
        this.loadCampaigns();
        this.loadStats();
        this.refreshEligibleCount();
      },
      error: () => this.snackBar.open('Failed to delete campaign', 'Dismiss', { duration: 3000 })
    });
  }

  deleteSelectedCampaigns(): void {
    const ids = Array.from(this.selectedCampaignIds);
    if (ids.length === 0) return;
    if (!confirm(`Are you sure you want to delete ${ids.length} selected campaign(s)?`)) return;

    this.svc.deleteCampaigns(ids).subscribe({
      next: () => {
        this.snackBar.open(`${ids.length} campaign(s) deleted`, 'Dismiss', { duration: 3000 });
        this.selectedCampaignIds.clear();
        this.loadCampaigns();
        this.loadStats();
        this.refreshEligibleCount();
      },
      error: () => this.snackBar.open('Failed to delete campaigns', 'Dismiss', { duration: 3000 })
    });
  }

  newCampaign(): void { this.router.navigate(['/email', 'new']); }
  goToAnalytics(): void { this.router.navigate(['/email', 'analytics']); }
  goToTemplates(): void { this.router.navigate(['/email', 'templates']); }
  openCampaign(c: Campaign): void { this.router.navigate(['/email', 'campaigns', c.id]); }

  sendFromElastic(): void {
    const dialogRef = this.dialog.open(SendAllEligibleDialogComponent, {
      width: '560px',
      data: { eligibleCount: this.eligibleCount }
    });

    dialogRef.afterClosed().subscribe((result: SendAllEligibleDialogResult | undefined) => {
      if (!result) return;

      this.sendingFromElastic = true;
      this.svc.sendFromElastic('', result.ignoreCooldown, result.overrideTemplateId, result.overrideCampaignId).subscribe({
        next: (response) => {
          this.sendingFromElastic = false;
          this.snackBar.open(response.data || 'Eligible emails dispatched!', undefined, { duration: 4000 });
          this.loadCampaigns();
          this.refreshEligibleCount();
        },
        error: () => {
          this.sendingFromElastic = false;
          this.snackBar.open('Failed to dispatch.', 'Dismiss', { duration: 5000 });
        },
      });
    });
  }

  statusClass(status: string): string {
    return {
      DRAFT:      'badge--draft',
      PROCESSING: 'badge--processing',
      SENDING:    'badge--sending',
      COMPLETED:  'badge--completed',
      FAILED:     'badge--failed',
    }[status] ?? '';
  }

  openSendSingleEmail(): void {
    const dialogRef = this.dialog.open(SendSingleEmailDialogComponent, {
      width: '650px',
      disableClose: false
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.snackBar.open('Single email processed successfully!', 'Dismiss', { duration: 4000 });
        this.loadCampaigns();
        this.loadStats();
      }
    });
  }

  goToLogs(): void { this.router.navigate(['/email', 'logs']); }

  trackById(_: number, c: Campaign): string { return c.id; }
}

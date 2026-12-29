import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';

import { SettingsService } from '../../services/settings.service';
import { EmailConfigDialogComponent, EmailConfigDialogData } from '../email-config-dialog/email-config-dialog.component';
import { TestEmailDialogComponent, TestEmailDialogData } from '../email-config-dialog/test-email-dialog.component';
import { EmailDeliveryLog, EmailProviderConfig, EmailProviderHealth } from '../../settings.models';

@Component({
  selector: 'app-email-config',
  standalone: true,
  imports: [
    CommonModule, FormsModule, MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
    MatMenuModule, MatDialogModule,
  ],
  templateUrl: './email-config.component.html',
  styleUrls: ['./email-config.component.scss'],
})
export class EmailConfigComponent implements OnInit {
  activeTab: 'providers' | 'logs' = 'providers';

  providers: EmailProviderConfig[] = [];
  providerStatus: EmailProviderHealth | null = null;
  loading = true;

  // Delivery logs state
  logs: EmailDeliveryLog[] = [];
  loadingLogs = false;
  logStatus: 'ALL' | 'FAILED' | 'SENT' = 'ALL';
  logCategory = 'ALL';
  logSearch = '';
  logPage = 0;
  readonly logPageSize = 20;
  logTotal = 0;
  logTotalPages = 0;
  private searchTimer: any = null;

  constructor(
    private svc: SettingsService,
    private snackBar: MatSnackBar,
    private dialog: MatDialog,
  ) {}

  ngOnInit(): void {
    this.load();
    this.loadProviderStatus();
  }

  switchTab(tab: 'providers' | 'logs'): void {
    this.activeTab = tab;
    if (tab === 'logs' && this.logs.length === 0 && !this.loadingLogs) {
      this.loadLogs();
    }
  }

  private load(): void {
    this.loading = true;
    this.svc.getEmailProviders().subscribe({
      next: p => { this.providers = p; this.loading = false; },
      error: () => { this.loading = false; this.snackBar.open('Failed to load email providers', 'Dismiss', { duration: 4000 }); },
    });
  }

  private loadProviderStatus(): void {
    this.svc.getEmailProviderStatus().subscribe({
      next: s => { this.providerStatus = s; },
      error: () => { this.providerStatus = null; },
    });
  }

  loadLogs(): void {
    this.loadingLogs = true;
    this.svc.getEmailDeliveryLogs({
      status: this.logStatus,
      category: this.logCategory,
      search: this.logSearch,
      page: this.logPage,
      size: this.logPageSize,
    }).subscribe({
      next: res => {
        this.logs = res?.content || [];
        this.logTotal = res?.totalElements ?? this.logs.length;
        this.logTotalPages = res?.totalPages ?? 0;
        this.loadingLogs = false;
      },
      error: () => {
        this.loadingLogs = false;
        this.snackBar.open('Failed to load email delivery logs', 'Dismiss', { duration: 4000 });
      },
    });
  }

  setLogStatus(status: 'ALL' | 'FAILED' | 'SENT'): void {
    this.logStatus = status;
    this.logPage = 0;
    this.loadLogs();
  }

  onLogCategoryChange(cat: string): void {
    this.logCategory = cat;
    this.logPage = 0;
    this.loadLogs();
  }

  onLogSearchChange(val: string): void {
    this.logSearch = val;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.logPage = 0;
      this.loadLogs();
    }, 300);
  }

  changeLogPage(nextPage: number): void {
    if (nextPage < 0 || nextPage >= this.logTotalPages) return;
    this.logPage = nextPage;
    this.loadLogs();
  }

  openAdd(): void {
    this.dialog.open(EmailConfigDialogComponent, {
      data: { provider: null } as EmailConfigDialogData,
      panelClass: 'ff-dialog',
      width: '600px',
      maxHeight: '90vh',
      disableClose: true,
    }).afterClosed().subscribe((saved: EmailProviderConfig | undefined) => {
      if (saved) {
        this.providers = [...this.providers, saved];
        this.loadProviderStatus();
        this.snackBar.open('Email provider added', undefined, { duration: 3000 });
      }
    });
  }

  openEdit(provider: EmailProviderConfig): void {
    this.dialog.open(EmailConfigDialogComponent, {
      data: { provider } as EmailConfigDialogData,
      panelClass: 'ff-dialog',
      width: '600px',
      maxHeight: '90vh',
      disableClose: true,
    }).afterClosed().subscribe((saved: EmailProviderConfig | undefined) => {
      if (saved) {
        this.providers = this.providers.map(p => p.id === saved.id ? saved : p);
        this.loadProviderStatus();
        this.snackBar.open('Email provider updated', undefined, { duration: 3000 });
      }
    });
  }

  setDefault(provider: EmailProviderConfig): void {
    this.svc.setDefaultEmailProvider(provider.id).subscribe({
      next: updated => {
        this.providers = this.providers.map(p => ({ ...p, isDefault: p.id === updated.id }));
        this.loadProviderStatus();
        this.snackBar.open(`"${updated.name}" is now the default sender`, undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to set default', 'Dismiss', { duration: 4000 }),
    });
  }

  openTest(provider: EmailProviderConfig): void {
    this.dialog.open(TestEmailDialogComponent, {
      data: { provider } as TestEmailDialogData,
      panelClass: 'ff-dialog',
      width: '420px',
    });
  }

  delete(provider: EmailProviderConfig): void {
    if (!confirm(`Delete "${provider.name}"? This cannot be undone.`)) return;
    this.svc.deleteEmailProvider(provider.id).subscribe({
      next: () => {
        this.providers = this.providers.filter(p => p.id !== provider.id);
        this.loadProviderStatus();
        this.snackBar.open('Provider deleted', undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to delete provider', 'Dismiss', { duration: 4000 }),
    });
  }

  providerTypeLabel(type: string): string {
    return { SMTP: 'SMTP', GMAIL: 'Gmail', AWS_SES: 'AWS SES' }[type] ?? type;
  }

  providerTypeIcon(type: string): string {
    return { SMTP: 'dns', GMAIL: 'mail', AWS_SES: 'cloud' }[type] ?? 'email';
  }

  providerTypeColor(type: string): string {
    return { SMTP: '#4338ca', GMAIL: '#dc2626', AWS_SES: '#d97706' }[type] ?? '#6b7280';
  }

  statusClass(status: string): string {
    return { ACTIVE: 'badge--green', INACTIVE: 'badge--grey', ERROR: 'badge--red' }[status] ?? 'badge--grey';
  }
}

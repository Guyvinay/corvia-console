import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';

import { SettingsService } from '../../services/settings.service';
import { EmailConfigDialogComponent, EmailConfigDialogData } from '../email-config-dialog/email-config-dialog.component';
import { TestEmailDialogComponent, TestEmailDialogData } from '../email-config-dialog/test-email-dialog.component';
import { EmailProviderConfig } from '../../settings.models';

@Component({
  selector: 'app-email-config',
  standalone: true,
  imports: [
    CommonModule, MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
    MatMenuModule, MatDialogModule,
  ],
  templateUrl: './email-config.component.html',
  styleUrls: ['./email-config.component.scss'],
})
export class EmailConfigComponent implements OnInit {
  providers: EmailProviderConfig[] = [];
  loading = true;

  constructor(
    private svc: SettingsService,
    private snackBar: MatSnackBar,
    private dialog: MatDialog,
  ) {}

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.loading = true;
    this.svc.getEmailProviders().subscribe({
      next: p => { this.providers = p; this.loading = false; },
      error: () => { this.loading = false; this.snackBar.open('Failed to load email providers', 'Dismiss', { duration: 4000 }); },
    });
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
        this.snackBar.open('Email provider updated', undefined, { duration: 3000 });
      }
    });
  }

  setDefault(provider: EmailProviderConfig): void {
    this.svc.setDefaultEmailProvider(provider.id).subscribe({
      next: updated => {
        // Clear all defaults, then set the new one
        this.providers = this.providers.map(p => ({ ...p, isDefault: p.id === updated.id }));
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

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EmailSenderService } from '../services/email-sender.service';
import { ResendHistoricalDialogComponent } from './resend-historical-dialog.component';

@Component({
  selector: 'app-email-logs',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatPaginatorModule,
    MatSnackBarModule,
    MatDialogModule,
  ],
  templateUrl: './email-logs.component.html',
  styleUrls: ['./email-logs.component.scss'],
})
export class EmailLogsComponent implements OnInit {
  logs: any[] = [];
  loading = true;
  totalElements = 0;
  pageSize = 25;
  pageIndex = 0;

  searchQuery = '';
  selectedStatus = '';

  selectedEmailsSet = new Set<string>();

  // Drawer details
  selectedDoc: any | null = null;
  recipientHistory: any[] = [];
  loadingHistory = false;
  drawerOpen = false;

  constructor(
    private svc: EmailSenderService,
    private router: Router,
    private snackBar: MatSnackBar,
    private dialog: MatDialog,
  ) {}

  ngOnInit(): void {
    this.loadLogs();
  }

  loadLogs(): void {
    this.loading = true;
    this.svc.getAllEmailLogs(this.pageIndex, this.pageSize, this.searchQuery, this.selectedStatus).subscribe({
      next: (res) => {
        this.loading = false;
        if (res?.data) {
          this.logs = res.data.content || [];
          this.totalElements = res.data.totalElements || 0;
        }
      },
      error: (err) => {
        this.loading = false;
        console.error('Failed to load email logs:', err);
        this.snackBar.open('Failed to load email logs.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  onSearch(): void {
    this.pageIndex = 0;
    this.loadLogs();
  }

  onFilterStatus(status: string): void {
    this.selectedStatus = this.selectedStatus === status ? '' : status;
    this.pageIndex = 0;
    this.loadLogs();
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadLogs();
  }

  expandedHistorySet = new Set<string>();

  openDetails(doc: any): void {
    this.selectedDoc = doc;
    this.drawerOpen = true;
    this.expandedHistorySet.clear();
    const email = doc.recipient?.email || doc.emailTo;
    if (email) {
      this.loadingHistory = true;
      this.svc.getRecipientHistory(email).subscribe({
        next: (res) => {
          this.loadingHistory = false;
          this.recipientHistory = res?.data || [];
        },
        error: (err) => {
          this.loadingHistory = false;
          console.error('Failed to fetch recipient history:', err);
        },
      });
    }
  }

  closeDrawer(): void {
    this.drawerOpen = false;
    this.selectedDoc = null;
    this.recipientHistory = [];
    this.expandedHistorySet.clear();
  }

  toggleExpandHistory(id: string): void {
    if (!id) return;
    if (this.expandedHistorySet.has(id)) {
      this.expandedHistorySet.delete(id);
    } else {
      this.expandedHistorySet.add(id);
    }
  }

  isHistoryExpanded(id: string): boolean {
    return !!id && this.expandedHistorySet.has(id);
  }

  goBack(): void {
    this.router.navigate(['/email']);
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'SENT':
      case 'SUCCESS':
        return 'badge--success';
      case 'READY':
      case 'DRAFT':
        return 'badge--ready';
      case 'SKIPPED':
        return 'badge--warning';
      case 'FAILED':
      case 'BOUNCED':
        return 'badge--danger';
      default:
        return 'badge--default';
    }
  }

  toggleSelectAll(): void {
    if (this.isAllSelected()) {
      this.selectedEmailsSet.clear();
    } else {
      this.logs.forEach(doc => {
        const email = doc.recipient?.email || doc.emailTo;
        if (email) this.selectedEmailsSet.add(email);
      });
    }
  }

  toggleEmailSelect(email: string, event: Event): void {
    event.stopPropagation();
    if (this.selectedEmailsSet.has(email)) {
      this.selectedEmailsSet.delete(email);
    } else {
      this.selectedEmailsSet.add(email);
    }
  }

  isEmailSelected(email: string): boolean {
    return this.selectedEmailsSet.has(email);
  }

  isAllSelected(): boolean {
    if (this.logs.length === 0) return false;
    return this.logs.every(doc => {
      const email = doc.recipient?.email || doc.emailTo;
      return email && this.selectedEmailsSet.has(email);
    });
  }

  openResendDialog(specificEmails?: string[]): void {
    const emailsToResend = specificEmails || Array.from(this.selectedEmailsSet);
    const ref = this.dialog.open(ResendHistoricalDialogComponent, {
      width: '520px',
      data: { selectedEmails: emailsToResend }
    });

    ref.afterClosed().subscribe((res) => {
      if (res) {
        this.selectedEmailsSet.clear();
        if (typeof res === 'string') {
          this.router.navigate(['/email', 'campaigns', res]);
        } else {
          this.loadLogs();
        }
      }
    });
  }
}

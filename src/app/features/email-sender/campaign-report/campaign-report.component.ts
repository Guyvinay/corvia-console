import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { interval, Subscription } from 'rxjs';
import { startWith, switchMap, takeWhile } from 'rxjs/operators';

import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';

import { EmailSenderService } from '../services/email-sender.service';
import { Campaign, EmailContact, EmailDocument, UploadResult } from '../email-sender.models';

@Component({
  selector: 'app-campaign-report',
  standalone: true,
  imports: [
    CommonModule, MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
    MatPaginatorModule,
  ],
  templateUrl: './campaign-report.component.html',
  styleUrls: ['./campaign-report.component.scss'],
})
export class CampaignReportComponent implements OnInit, OnDestroy {
  campaign!: Campaign;
  emailDocs: EmailDocument[] = [];
  loading = true;
  eligibleCount = 0;
  sending = false;

  private pollSub?: Subscription;
  
  contacts: EmailContact[] = [];
  loadingContacts = false;
  contactsPage = 0;
  contactsSize = 25;
  totalContacts = 0;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private svc: EmailSenderService,
    private snackBar: MatSnackBar,
  ) {}
  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id')!;

    this.svc.getCampaign(id).subscribe({
      next: c => {
        this.campaign = c.data;
        this.loading  = false;
        this.loadContacts();
        if (c.data.status === 'SENDING' || c.data.status === 'PROCESSING') {
          this.startPolling();
        }
      },
      error: () => { this.loading = false; },
    });

    this.svc.getEligibleCount(id)
    .subscribe(n => {
      this.eligibleCount = n;
    });
  }

  loadContacts(page: number = this.contactsPage, size: number = this.contactsSize): void {
    if (!this.campaign?.id) return;
    this.loadingContacts = true;
    this.contactsPage = page;
    this.contactsSize = size;

    this.svc.getCampaignContacts(this.campaign.id, page, size)
      .subscribe({
        next: (res) => {
          const data = res.data;
          this.contacts = data?.content || [];
          this.totalContacts = data?.totalElements || 0;
        },
        error: () => {
          this.contacts = [];
          this.totalContacts = 0;
        },
        complete: () => {
          this.loadingContacts = false;
        }
      });
  }

  onContactsPageChange(event: PageEvent): void {
    this.loadContacts(event.pageIndex, event.pageSize);
  }


  ngOnDestroy(): void { this.pollSub?.unsubscribe(); }

  private startPolling(): void {
    if (!this.campaign?.id) return;
    this.pollSub?.unsubscribe();
    this.pollSub = interval(2500).pipe(
      startWith(0),
      switchMap(() => this.svc.getCampaignProgress(this.campaign.id)),
      takeWhile(res => !res.data?.isFinished && (res.data?.status === 'SENDING' || res.data?.status === 'PROCESSING'), true),
    ).subscribe(res => {
      if (res?.data && this.campaign) {
        const p = res.data;
        this.campaign = {
          ...this.campaign,
          status: p.status as any,
          sentEmails: p.sentEmails,
          failedEmails: p.failedEmails
        };
        this.loadContacts();
        if (p.isFinished || (p.status !== 'SENDING' && p.status !== 'PROCESSING')) {
          this.pollSub?.unsubscribe();
        }
      }
    });
  }

  sendNow(): void {
    this.sending = true;
    this.svc.sendFromElastic(this.campaign.id, false).subscribe({
      next: (response) => {
        console.log("Response: ", response);
        this.sending = false;
        this.snackBar.open('Emails dispatched!', undefined, { duration: 3000 });
        this.startPolling();
      },
      error: () => {
        this.sending = false;
        this.snackBar.open('Failed to dispatch.', 'Dismiss', { duration: 5000 });
      },
    });
  }

  overrideAndSendAll(): void {
    if (!this.campaign?.id) return;
    const total = this.campaign.totalEmails || this.totalContacts;
    if (!confirm(`Are you sure you want to bypass the cooldown restriction and force-send to all ${total} contacts in this campaign?`)) {
      return;
    }

    this.sending = true;
    this.svc.sendFromElastic(this.campaign.id, true).subscribe({
      next: (response) => {
        this.sending = false;
        this.snackBar.open('Override enabled! All emails submitted for dispatch.', undefined, { duration: 4000 });
        this.startPolling();
      },
      error: () => {
        this.sending = false;
        this.snackBar.open('Failed to dispatch.', 'Dismiss', { duration: 5000 });
      },
    });
  }

  selectedContactEmails = new Set<string>();

  toggleSelectAllContacts(): void {
    if (this.isAllContactsSelected) {
      this.selectedContactEmails.clear();
    } else {
      this.contacts.forEach(c => this.selectedContactEmails.add(c.email));
    }
  }

  toggleSelectContact(email: string): void {
    if (this.selectedContactEmails.has(email)) {
      this.selectedContactEmails.delete(email);
    } else {
      this.selectedContactEmails.add(email);
    }
  }

  get isAllContactsSelected(): boolean {
    return this.contacts.length > 0 && this.selectedContactEmails.size === this.contacts.length;
  }

  deleteContact(email: string): void {
    if (!confirm(`Are you sure you want to delete contact "${email}"?`)) return;
    this.svc.deleteCampaignContacts(this.campaign.id, [email]).subscribe({
      next: () => {
        this.snackBar.open('Contact deleted', 'Dismiss', { duration: 3000 });
        this.selectedContactEmails.delete(email);
        this.loadContacts();
        this.refreshCampaignInfo();
      },
      error: () => this.snackBar.open('Failed to delete contact', 'Dismiss', { duration: 3000 })
    });
  }

  deleteSelectedContacts(): void {
    const emails = Array.from(this.selectedContactEmails);
    if (emails.length === 0) return;
    if (!confirm(`Are you sure you want to delete ${emails.length} selected contact(s)?`)) return;

    this.svc.deleteCampaignContacts(this.campaign.id, emails).subscribe({
      next: () => {
        this.snackBar.open(`${emails.length} contact(s) deleted`, 'Dismiss', { duration: 3000 });
        this.selectedContactEmails.clear();
        this.loadContacts();
        this.refreshCampaignInfo();
      },
      error: () => this.snackBar.open('Failed to delete contacts', 'Dismiss', { duration: 3000 })
    });
  }

  deleteCurrentCampaign(): void {
    if (!this.campaign?.id) return;
    if (!confirm(`Are you sure you want to delete campaign "${this.campaign.name}" and all its contacts?`)) return;

    this.svc.deleteCampaign(this.campaign.id).subscribe({
      next: () => {
        this.snackBar.open('Campaign deleted successfully', 'Dismiss', { duration: 3000 });
        this.router.navigate(['/email']);
      },
      error: () => this.snackBar.open('Failed to delete campaign', 'Dismiss', { duration: 3000 })
    });
  }

  get hasReadyContacts(): boolean {
    return this.contacts.some(c => c.status === 'READY');
  }

  sendReadyEmails(): void {
    if (!this.campaign?.id) return;

    this.sending = true;
    this.svc.sendFromElastic(this.campaign.id, true).subscribe({
      next: () => {
        this.snackBar.open('Sending ready emails...', 'Dismiss', { duration: 4000 });
        this.startPolling();
      },
      error: (err) => {
        this.sending = false;
        console.error('Failed to send ready emails:', err);
        this.snackBar.open('Failed to trigger send for ready emails.', 'Dismiss', { duration: 4000 });
      }
    });
  }

  resendFailedEmails(): void {
    if (!this.campaign?.id) return;

    this.sending = true;
    this.svc.sendFromElastic(this.campaign.id, false, undefined, undefined, undefined, true).subscribe({
      next: () => {
        this.snackBar.open(`Resending ${this.campaign.failedEmails} failed email(s)...`, 'Dismiss', { duration: 4000 });
        this.startPolling();
      },
      error: (err) => {
        this.sending = false;
        console.error('Failed to resend failed emails:', err);
        this.snackBar.open('Failed to trigger resend for failed emails.', 'Dismiss', { duration: 4000 });
      }
    });
  }

  resendSelectedContacts(): void {
    if (!this.campaign?.id || this.selectedContactEmails.size === 0) return;

    const emailsToResend = Array.from(this.selectedContactEmails);
    this.sending = true;
    this.svc.sendFromElastic(this.campaign.id, true, undefined, undefined, emailsToResend, true).subscribe({
      next: () => {
        this.snackBar.open(`Resending ${emailsToResend.length} selected email(s)...`, 'Dismiss', { duration: 4000 });
        this.selectedContactEmails.clear();
        this.startPolling();
      },
      error: (err) => {
        this.sending = false;
        console.error('Failed to resend selected contacts:', err);
        this.snackBar.open('Failed to trigger resend for selected contacts.', 'Dismiss', { duration: 4000 });
      }
    });
  }

  refreshCampaignInfo(): void {
    this.svc.getCampaign(this.campaign.id).subscribe({
      next: c => { if (c?.data) this.campaign = c.data; }
    });
    this.svc.getEligibleCount(this.campaign.id).subscribe(n => this.eligibleCount = n);
  }

  goBack(): void { this.router.navigate(['/email']); }

  addEmails(): void {
    if (this.campaign?.id) {
      this.router.navigate(['/email', 'new'], { queryParams: { campaignId: this.campaign.id } });
    }
  }

  get sentPercent(): number {
    if (!this.campaign?.totalEmails || this.campaign.totalEmails <= 0) return 0;
    return Math.min(100, Math.round((this.campaign.sentEmails / this.campaign.totalEmails) * 100));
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

  docStatusClass(status: string): string {
    return {
      SENT:    'doc-badge--sent',
      PENDING: 'doc-badge--pending',
      FAILED:  'doc-badge--failed',
      SKIPPED: 'doc-badge--skipped',
    }[status] ?? '';
  }
}

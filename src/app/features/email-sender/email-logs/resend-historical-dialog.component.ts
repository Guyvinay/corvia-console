import { Component, OnInit, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { EmailSenderService } from '../services/email-sender.service';
import { Campaign, EmailContact, EmailTemplate, ResendHistoricalRequest } from '../email-sender.models';

export interface ResendDialogData {
  selectedEmails?: string[];
}

@Component({
  selector: 'app-resend-historical-dialog',
  standalone: true,
  imports: [
    CommonModule, FormsModule, MatDialogModule,
    MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
  ],
  template: `
    <div class="dialog-container">
      <div class="dialog-header">
        <h2 class="dialog-title">
          <mat-icon>send</mat-icon> Re-send Past / Historical Emails
        </h2>
        <button class="icon-btn" (click)="close()">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <div class="dialog-body" *ngIf="!loadingTemplates; else loadingTpl">
        <p class="dialog-desc">
          Select a template, set runtime cooldown hours, and review/exclude candidate emails before dispatching.
        </p>

        <!-- Template Selection -->
        <div class="section">
          <label class="section-label"><mat-icon>description</mat-icon> Select Email Template *</label>
          <select class="ff-select" [(ngModel)]="selectedTemplateId">
            <option value="" disabled>-- Choose a Template --</option>
            <option *ngFor="let t of templates" [value]="t.id">{{ t.name }} ({{ t.subject }})</option>
          </select>
        </div>

        <!-- Cooldown Duration -->
        <div class="section" style="margin-top:14px;">
          <label class="section-label"><mat-icon>schedule</mat-icon> Cooldown Interval (Hours)</label>
          <div class="input-row align-center">
            <input
              type="number"
              class="ff-input"
              style="max-width: 130px;"
              [(ngModel)]="cooldownHours"
              (change)="fetchCandidatesPreview()"
              placeholder="480"
              min="0"
            />
            <span class="cooldown-badge">{{ getCooldownDaysText() }}</span>
            <button class="ff-btn ghost sm" (click)="fetchCandidatesPreview()" title="Refresh Candidate List">
              <mat-icon>refresh</mat-icon> Refresh
            </button>
          </div>
          <p class="field-hint">
            Only emails whose last sent date is older than {{ cooldownHours || 0 }} hours ago will be eligible.
          </p>
        </div>

        <!-- Candidate Emails Preview Section -->
        <div class="section candidate-section" style="margin-top:16px;">
          <div class="candidate-header">
            <label class="section-label" style="margin-bottom:0;">
              <mat-icon>group</mat-icon> Candidate Recipients ({{ getActiveCandidatesCount() }})
            </label>
            <div class="candidate-header__actions" *ngIf="candidateEmails.length > 0">
              <button class="btn-link text-danger" (click)="excludeAll()" *ngIf="getActiveCandidatesCount() > 0">
                Exclude All
              </button>
              <button class="btn-link text-primary" (click)="restoreAll()" *ngIf="excludedEmailsSet.size > 0">
                Restore All ({{ excludedEmailsSet.size }})
              </button>
            </div>
          </div>

          <!-- Loading Candidates Spinner -->
          <div *ngIf="loadingCandidates" class="loading-center-sm">
            <mat-spinner diameter="20"></mat-spinner>
            <span>Fetching candidate emails from index…</span>
          </div>

          <!-- Candidate Search & List -->
          <div *ngIf="!loadingCandidates">
            <div class="candidate-search-wrap" *ngIf="candidateEmails.length > 0">
              <mat-icon>search</mat-icon>
              <input
                type="text"
                class="ff-input sm"
                placeholder="Filter candidate emails by email, name, or company..."
                [(ngModel)]="candidateSearch"
              />
            </div>

            <div class="candidate-list-box" *ngIf="filteredCandidates.length > 0">
              <div
                *ngFor="let c of filteredCandidates"
                class="candidate-row"
                [class.candidate-row--excluded]="excludedEmailsSet.has(c.email)"
              >
                <div class="candidate-row__info">
                  <span class="candidate-email">{{ c.email }}</span>
                  <span class="candidate-meta" *ngIf="c.name || c.company">
                    {{ c.name }} <ng-container *ngIf="c.company">({{ c.company }})</ng-container>
                  </span>
                </div>
                <button
                  class="remove-candidate-btn"
                  [attr.title]="excludedEmailsSet.has(c.email) ? 'Restore email' : 'Remove email from resend list'"
                  (click)="toggleExclude(c.email)"
                >
                  <mat-icon>{{ excludedEmailsSet.has(c.email) ? 'undo' : 'delete_outline' }}</mat-icon>
                </button>
              </div>
            </div>

            <div *ngIf="candidateEmails.length === 0" class="empty-candidates">
              No candidate emails found matching the selected cooldown criteria.
            </div>
          </div>
        </div>

        <!-- Campaign Selection Mode -->
        <div class="section" style="margin-top:16px;">
          <label class="section-label"><mat-icon>campaign</mat-icon> Target Campaign</label>
          <div class="mode-toggle-group" style="display:flex; gap:16px; margin-bottom:8px;">
            <label style="display:flex; align-items:center; gap:6px; font-size:12.5px; cursor:pointer;">
              <input type="radio" name="cmpMode" value="NEW" [(ngModel)]="campaignMode" />
              <span>Create New Campaign</span>
            </label>
            <label style="display:flex; align-items:center; gap:6px; font-size:12.5px; cursor:pointer;">
              <input type="radio" name="cmpMode" value="EXISTING" [(ngModel)]="campaignMode" />
              <span>Add to Existing Campaign</span>
            </label>
          </div>

          <div *ngIf="campaignMode === 'NEW'">
            <input
              type="text"
              class="ff-input"
              [(ngModel)]="campaignName"
              placeholder="e.g. Historical Re-send Campaign"
            />
          </div>

          <div *ngIf="campaignMode === 'EXISTING'">
            <select class="ff-select" [(ngModel)]="existingCampaignId">
              <option value="" disabled>-- Choose Existing Campaign --</option>
              <option *ngFor="let c of userCampaigns" [value]="c.id">
                {{ c.name }} ({{ c.totalEmails }} contacts - {{ c.status }})
              </option>
            </select>
          </div>
        </div>

        <!-- Cooldown & Execution Options -->
        <div class="section options-card" style="margin-top:16px; background:#fffbe8; padding:12px; border-radius:8px; border:1px solid #fef3c7;">
          <label class="section-label" style="color:#b45309; margin-bottom:6px;"><mat-icon style="color:#d97706;">flash_on</mat-icon> Execution Options</label>
          <div style="display:flex; flex-direction:column; gap:8px;">
            <label style="display:flex; align-items:center; gap:8px; font-size:12.5px; cursor:pointer; color:#92400e;">
              <input type="checkbox" [(ngModel)]="ignoreCooldown" (change)="fetchCandidatesPreview()" />
              <span><strong>Override Restriction:</strong> Force send ignoring cooldown rules</span>
            </label>
            <label style="display:flex; align-items:center; gap:8px; font-size:12.5px; cursor:pointer; color:#92400e;">
              <input type="checkbox" [(ngModel)]="sendImmediately" />
              <span><strong>Send Immediately:</strong> Dispatch emails via queue right after preparing</span>
            </label>
          </div>
        </div>

      </div>

      <ng-template #loadingTpl>
        <div class="loading-center">
          <mat-spinner diameter="32"></mat-spinner>
          <span>Loading available templates…</span>
        </div>
      </ng-template>

      <div class="dialog-actions">
        <button class="ff-btn ghost sm" (click)="close()">Cancel</button>
        <button
          class="ff-btn primary sm"
          (click)="submit()"
          [disabled]="submitting || !selectedTemplateId || (campaignMode === 'EXISTING' && !existingCampaignId) || getActiveCandidatesCount() === 0"
        >
          <mat-spinner *ngIf="submitting" diameter="13"></mat-spinner>
          <mat-icon *ngIf="!submitting">send</mat-icon> {{ sendImmediately ? 'Send Now (' + getActiveCandidatesCount() + ')' : 'Prepare Emails (' + getActiveCandidatesCount() + ')' }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    .dialog-container { padding: 24px; max-width: 560px; width: 100%; background: #ffffff; }
    .dialog-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .dialog-title { font-size: 16px; font-weight: 600; margin: 0; display: flex; align-items: center; gap: 8px; mat-icon { color: #6366f1; } }
    .icon-btn { border: none; background: none; cursor: pointer; color: #9ca3af; display: flex; align-items: center; &:hover { color: #111827; } }
    .dialog-desc { font-size: 12.5px; color: #4b5563; margin-bottom: 14px; line-height: 1.5; }
    .section-label { font-size: 13px; font-weight: 500; color: #111827; display: flex; align-items: center; gap: 6px; margin-bottom: 6px; mat-icon { font-size: 16px; width: 16px; height: 16px; color: #6b7280; } }
    .input-row { display: flex; gap: 8px; margin-bottom: 4px; }
    .align-center { align-items: center; }
    .cooldown-badge { font-size: 12px; font-weight: 600; color: #6366f1; background: #eef2ff; padding: 4px 10px; border-radius: 6px; }
    .field-hint { font-size: 11.5px; color: #6b7280; margin: 4px 0 0 0; }
    .ff-input, .ff-select {
      width: 100%; height: 36px; padding: 0 10px; border-radius: 6px; border: 1px solid #e5e7eb;
      font-size: 13px; outline: none; background: #ffffff;
      &:focus { border-color: #6366f1; }
      &.sm { height: 32px; font-size: 12.5px; }
    }
    .candidate-section { background: #f9fafb; padding: 12px; border-radius: 8px; border: 1px solid #e5e7eb; }
    .candidate-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
    .candidate-header__actions { display: flex; gap: 10px; }
    .btn-link { background: none; border: none; font-size: 11.5px; font-weight: 600; cursor: pointer; text-decoration: underline; padding: 0; }
    .text-danger { color: #ef4444; }
    .text-primary { color: #6366f1; }
    .candidate-search-wrap { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; background: #ffffff; padding: 2px 8px; border-radius: 6px; border: 1px solid #e5e7eb; mat-icon { font-size: 16px; width: 16px; height: 16px; color: #9ca3af; } }
    .candidate-list-box { max-height: 180px; overflow-y: auto; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 6px; }
    .candidate-row {
      display: flex; align-items: center; justify-content: space-between; padding: 7px 12px; border-bottom: 1px solid #f3f4f6; font-size: 12.5px;
      &:last-child { border-bottom: none; }
      &--excluded { background: #fef2f2; opacity: 0.6; .candidate-email { text-decoration: line-through; color: #ef4444; } }
    }
    .candidate-row__info { display: flex; flex-direction: column; gap: 2px; }
    .candidate-email { font-weight: 500; color: #111827; }
    .candidate-meta { font-size: 11px; color: #6b7280; }
    .remove-candidate-btn {
      border: none; background: none; cursor: pointer; color: #9ca3af; padding: 4px; border-radius: 4px; display: flex; align-items: center;
      &:hover { color: #ef4444; background: #fee2e2; }
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }
    .loading-center-sm { display: flex; align-items: center; gap: 8px; padding: 16px 0; font-size: 12px; color: #6b7280; }
    .empty-candidates { padding: 16px; text-align: center; font-size: 12px; color: #6b7280; }
    .loading-center { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 32px 0; font-size: 13px; }
    .dialog-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
  `]
})
export class ResendHistoricalDialogComponent implements OnInit {
  templates: EmailTemplate[] = [];
  userCampaigns: Campaign[] = [];
  loadingTemplates = true;
  submitting = false;

  selectedTemplateId = '';
  cooldownHours = 480;
  campaignMode: 'NEW' | 'EXISTING' = 'NEW';
  campaignName = '';
  existingCampaignId = '';
  ignoreCooldown = false;
  sendImmediately = true;

  candidateEmails: EmailContact[] = [];
  loadingCandidates = false;
  candidateSearch = '';
  excludedEmailsSet = new Set<string>();

  constructor(
    private dialogRef: MatDialogRef<ResendHistoricalDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: ResendDialogData,
    private svc: EmailSenderService,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.svc.getRestrictions().subscribe({
      next: (r) => {
        if (r?.data?.resendCooldownHours != null) {
          this.cooldownHours = r.data.resendCooldownHours;
        }
        this.fetchCandidatesPreview();
      },
      error: () => {
        this.fetchCandidatesPreview();
      }
    });

    this.svc.getTemplates().subscribe({
      next: (res) => {
        this.loadingTemplates = false;
        this.templates = res?.data?.content || [];
        if (this.templates.length > 0) {
          this.selectedTemplateId = this.templates[0].id;
        }
      },
      error: (err) => {
        this.loadingTemplates = false;
        console.error('Failed to load templates:', err);
      }
    });

    this.svc.getCampaigns().subscribe({
      next: (res) => {
        this.userCampaigns = res?.data?.content || [];
        if (this.userCampaigns.length > 0) {
          this.existingCampaignId = this.userCampaigns[0].id;
        }
      },
      error: (err) => {
        console.error('Failed to load campaigns:', err);
      }
    });
  }

  fetchCandidatesPreview(): void {
    this.loadingCandidates = true;
    const hoursToUse = this.ignoreCooldown ? 0 : this.cooldownHours;
    this.svc.previewHistoricalEmails(hoursToUse, this.data?.selectedEmails).subscribe({
      next: (res) => {
        this.loadingCandidates = false;
        this.candidateEmails = res?.data || [];
        this.excludedEmailsSet.clear();
      },
      error: (err) => {
        this.loadingCandidates = false;
        console.error('Failed to preview candidate emails:', err);
        this.candidateEmails = [];
      }
    });
  }

  get filteredCandidates(): EmailContact[] {
    if (!this.candidateSearch.trim()) return this.candidateEmails;
    const q = this.candidateSearch.trim().toLowerCase();
    return this.candidateEmails.filter(c =>
      (c.email && c.email.toLowerCase().includes(q)) ||
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.company && c.company.toLowerCase().includes(q))
    );
  }

  toggleExclude(email: string): void {
    if (this.excludedEmailsSet.has(email)) {
      this.excludedEmailsSet.delete(email);
    } else {
      this.excludedEmailsSet.add(email);
    }
  }

  excludeAll(): void {
    this.candidateEmails.forEach(c => this.excludedEmailsSet.add(c.email));
  }

  restoreAll(): void {
    this.excludedEmailsSet.clear();
  }

  getActiveCandidatesCount(): number {
    return this.candidateEmails.filter(c => !this.excludedEmailsSet.has(c.email)).length;
  }

  getCooldownDaysText(): string {
    const hours = this.cooldownHours || 0;
    const days = (hours / 24).toFixed(1).replace(/\.0$/, '');
    return `≈ ${days} days (${hours} hours)`;
  }

  submit(): void {
    if (!this.selectedTemplateId) return;

    const activeEmails = this.candidateEmails
      .map(c => c.email)
      .filter(e => e && !this.excludedEmailsSet.has(e));

    if (activeEmails.length === 0) {
      this.snackBar.open('No active candidate emails selected to resend.', 'Dismiss', { duration: 3000 });
      return;
    }

    if (this.campaignMode === 'EXISTING' && !this.existingCampaignId) {
      this.snackBar.open('Please select an existing campaign.', 'Dismiss', { duration: 3000 });
      return;
    }

    this.submitting = true;

    const payload: ResendHistoricalRequest = {
      templateId: this.selectedTemplateId,
      campaignMode: this.campaignMode,
      campaignId: this.campaignMode === 'EXISTING' ? this.existingCampaignId : undefined,
      campaignName: this.campaignMode === 'NEW' ? (this.campaignName.trim() || undefined) : undefined,
      ignoreCooldown: this.ignoreCooldown,
      sendImmediately: this.sendImmediately,
      cooldownHours: this.ignoreCooldown ? 0 : this.cooldownHours,
      selectedEmails: activeEmails
    };

    this.svc.resendHistoricalEmails(payload).subscribe({
      next: (res) => {
        this.submitting = false;
        const targetId = res?.data?.campaignId || (this.campaignMode === 'EXISTING' ? this.existingCampaignId : null);
        const msg = this.sendImmediately
          ? `Dispatched ${activeEmails.length} emails immediately!`
          : `Prepared ${activeEmails.length} emails for campaign!`;
        this.snackBar.open(msg, 'Dismiss', { duration: 4000 });
        this.dialogRef.close(targetId || true);
      },
      error: (err) => {
        this.submitting = false;
        console.error('Failed to resend historical emails:', err);
        this.snackBar.open('Failed to prepare campaign for historical emails.', 'Dismiss', { duration: 4000 });
      }
    });
  }

  close(): void {
    this.dialogRef.close(false);
  }
}

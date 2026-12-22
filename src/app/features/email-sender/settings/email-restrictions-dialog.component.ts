import { Component, OnInit, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { EmailSenderService } from '../services/email-sender.service';
import { EmailRestrictionRule } from '../email-sender.models';

@Component({
  selector: 'app-email-restrictions-dialog',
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
          <mat-icon>shield</mat-icon> Tenant Email Restrictions
        </h2>
        <button class="icon-btn" (click)="close()">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <div class="dialog-body" *ngIf="!loading; else loadingTpl">
        <p class="dialog-desc">
          Configure domain and recipient email blocklists. Any contact matching these rules will be automatically marked as <strong>SKIPPED</strong> during preparation and excluded from sending.
        </p>

        <!-- Blocked Domains Section -->
        <div class="section">
          <label class="section-label">
            <mat-icon>domain_disabled</mat-icon> Blocked Domains
          </label>
          <div class="input-row">
            <input
              class="ff-input"
              [(ngModel)]="newDomain"
              (keyup.enter)="addDomain()"
              placeholder="e.g. company.com or blocked-domain.org"
            />
            <button class="ff-btn secondary sm" (click)="addDomain()">Add</button>
          </div>
          <div class="chip-list">
            <span *ngFor="let domain of blockedDomains; let i = index" class="chip chip--domain">
              &#64;{{ domain }}
              <button (click)="removeDomain(i)"><mat-icon>close</mat-icon></button>
            </span>
            <span *ngIf="blockedDomains.length === 0" class="empty-text">No domains blocked.</span>
          </div>
        </div>

        <!-- Blocked Emails Section -->
        <div class="section" style="margin-top:20px;">
          <label class="section-label">
            <mat-icon>person_off</mat-icon> Blocked Email Addresses
          </label>
          <div class="input-row">
            <input
              class="ff-input"
              [(ngModel)]="newEmail"
              (keyup.enter)="addEmail()"
              placeholder="e.g. do-not-email@example.com"
            />
            <button class="ff-btn secondary sm" (click)="addEmail()">Add</button>
          </div>
          <div class="chip-list">
            <span *ngFor="let email of blockedEmails; let i = index" class="chip chip--email">
              {{ email }}
              <button (click)="removeEmail(i)"><mat-icon>close</mat-icon></button>
            </span>
            <span *ngIf="blockedEmails.length === 0" class="empty-text">No email addresses blocked.</span>
          </div>
        </div>

        <!-- Resend Cooldown Section -->
        <div class="section" style="margin-top:20px;">
          <label class="section-label">
            <mat-icon>schedule</mat-icon> Re-send Cooldown Interval (Hours)
          </label>
          <div class="input-row align-center">
            <input
              type="number"
              class="ff-input"
              style="max-width: 140px;"
              [(ngModel)]="resendCooldownHours"
              placeholder="480"
              min="1"
            />
            <span class="cooldown-hint">{{ getCooldownDaysText() }}</span>
          </div>
          <p class="field-hint">
            Minimum required hours before a previously contacted email address becomes eligible to receive emails again across campaigns.
          </p>
        </div>
      </div>

      <ng-template #loadingTpl>
        <div class="loading-center">
          <mat-spinner diameter="32"></mat-spinner>
          <span>Loading restriction rules…</span>
        </div>
      </ng-template>

      <div class="dialog-actions">
        <button class="ff-btn ghost sm" (click)="close()">Cancel</button>
        <button class="ff-btn primary sm" (click)="save()" [disabled]="saving || loading">
          <mat-spinner *ngIf="saving" diameter="13"></mat-spinner>
          <mat-icon *ngIf="!saving">save</mat-icon> Save changes
        </button>
      </div>
    </div>
  `,
  styles: [`
    .dialog-container {
      padding: 24px;
      max-width: 520px;
      width: 100%;
      background: var(--ff-surface, #ffffff);
    }
    .dialog-header {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 12px;
    }
    .dialog-title {
      font-size: 16px; font-weight: 600; margin: 0; display: flex; align-items: center; gap: 8px;
      mat-icon { color: var(--ff-accent, #6366f1); }
    }
    .icon-btn {
      border: none; background: none; cursor: pointer; color: var(--ff-text-tertiary, #9ca3af);
      display: flex; align-items: center;
      &:hover { color: var(--ff-text-primary, #111827); }
    }
    .dialog-desc {
      font-size: 12.5px; color: var(--ff-text-secondary, #4b5563); margin-bottom: 16px; line-height: 1.5;
    }
    .section-label {
      font-size: 13px; font-weight: 500; color: var(--ff-text-primary, #111827);
      display: flex; align-items: center; gap: 6px; margin-bottom: 6px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: var(--ff-text-secondary, #6b7280); }
    }
    .input-row { display: flex; gap: 8px; margin-bottom: 8px; }
    .align-center { align-items: center; }
    .cooldown-hint { font-size: 12.5px; font-weight: 600; color: #6366f1; background: #eef2ff; padding: 4px 10px; border-radius: 6px; }
    .field-hint { font-size: 11.5px; color: #6b7280; margin: 4px 0 0 0; }
    .ff-input {
      flex: 1; height: 34px; padding: 0 10px; border-radius: 6px; border: 1px solid var(--ff-border, #e5e7eb);
      font-size: 13px; outline: none;
      &:focus { border-color: var(--ff-accent, #6366f1); }
    }
    .chip-list { display: flex; flex-wrap: wrap; gap: 6px; min-height: 32px; align-items: center; }
    .chip {
      display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 14px;
      font-size: 12px; font-weight: 500; font-family: 'DM Mono', monospace;
      button {
        border: none; background: none; cursor: pointer; padding: 0; display: flex; align-items: center;
        mat-icon { font-size: 14px; width: 14px; height: 14px; }
      }
      &--domain { background: #fee2e2; color: #991b1b; button { color: #b91c1c; } }
      &--email  { background: #fef3c7; color: #92400e; button { color: #b45309; } }
    }
    .empty-text { font-size: 12px; color: var(--ff-text-tertiary, #9ca3af); font-style: italic; }
    .loading-center { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 32px 0; font-size: 13px; }
    .dialog-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 24px; }
  `]
})
export class EmailRestrictionsDialogComponent implements OnInit {
  loading = true;
  saving = false;

  blockedDomains: string[] = [];
  blockedEmails: string[] = [];
  resendCooldownHours = 480;

  newDomain = '';
  newEmail = '';

  constructor(
    private dialogRef: MatDialogRef<EmailRestrictionsDialogComponent>,
    private svc: EmailSenderService,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.svc.getRestrictions().subscribe({
      next: (res) => {
        if (res?.data) {
          this.blockedDomains = res.data.blockedDomains || [];
          this.blockedEmails = res.data.blockedEmails || [];
          this.resendCooldownHours = res.data.resendCooldownHours ?? 480;
        }
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Failed to load restriction settings', 'Dismiss', { duration: 3000 });
      }
    });
  }

  getCooldownDaysText(): string {
    const hours = this.resendCooldownHours || 0;
    const days = (hours / 24).toFixed(1).replace(/\.0$/, '');
    return `≈ ${days} days (${hours} hours)`;
  }

  addDomain(): void {
    const val = this.newDomain.trim().toLowerCase().replace(/^@+/, '');
    if (val && !this.blockedDomains.includes(val)) {
      this.blockedDomains.push(val);
    }
    this.newDomain = '';
  }

  removeDomain(index: number): void {
    this.blockedDomains.splice(index, 1);
  }

  addEmail(): void {
    const val = this.newEmail.trim().toLowerCase();
    if (val && val.includes('@') && !this.blockedEmails.includes(val)) {
      this.blockedEmails.push(val);
    }
    this.newEmail = '';
  }

  removeEmail(index: number): void {
    this.blockedEmails.splice(index, 1);
  }

  save(): void {
    this.saving = true;
    const payload: EmailRestrictionRule = {
      blockedDomains: this.blockedDomains,
      blockedEmails: this.blockedEmails,
      resendCooldownHours: this.resendCooldownHours
    };

    this.svc.updateRestrictions(payload).subscribe({
      next: () => {
        this.saving = false;
        this.snackBar.open('Restrictions saved successfully', 'Dismiss', { duration: 3000 });
        this.dialogRef.close(true);
      },
      error: () => {
        this.saving = false;
        this.snackBar.open('Failed to save restrictions', 'Dismiss', { duration: 3000 });
      }
    });
  }

  close(): void {
    this.dialogRef.close(false);
  }
}

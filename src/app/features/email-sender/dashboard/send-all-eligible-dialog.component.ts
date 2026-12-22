import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCheckboxModule } from '@angular/material/checkbox';

import { EmailSenderService } from '../services/email-sender.service';
import { Campaign, EmailTemplate } from '../email-sender.models';

export interface SendAllEligibleDialogData {
  eligibleCount: number;
}

export interface SendAllEligibleDialogResult {
  overrideTemplateId?: string;
  overrideCampaignId?: string;
  ignoreCooldown: boolean;
  setAsDefaultTemplate?: boolean;
}

@Component({
  selector: 'app-send-all-eligible-dialog',
  standalone: true,
  imports: [
    CommonModule, FormsModule, MatDialogModule, MatIconModule,
    MatButtonModule, MatProgressSpinnerModule, MatCheckboxModule
  ],
  template: `
    <div class="dialog-container">
      <div class="dialog-header">
        <h2 mat-dialog-title class="dialog-title">
          <mat-icon style="color:#6366f1;">send</mat-icon>
          Send All Eligible Emails
        </h2>
        <button mat-icon-button (click)="cancel()" style="color:#9ca3af;"><mat-icon>close</mat-icon></button>
      </div>

      <mat-dialog-content class="dialog-body">
        <p class="dialog-subtitle">
          You are about to dispatch <strong>{{ data.eligibleCount }}</strong> eligible email(s). Choose template and campaign options below.
        </p>

        <!-- Template Selection Section -->
        <div class="section-card">
          <h3 class="section-heading">
            <mat-icon style="font-size:18px; width:18px; height:18px; color:#4f46e5;">description</mat-icon>
            Template Selection
          </h3>

          <div class="radio-group">
            <label class="radio-label">
              <input type="radio" name="templateMode" value="ORIGINAL" [(ngModel)]="templateMode" />
              <span>Use original template attached to each email</span>
            </label>
            <label class="radio-label">
              <input type="radio" name="templateMode" value="OVERRIDE" [(ngModel)]="templateMode" />
              <span>Override with renewed / specific template</span>
            </label>
          </div>

          <div *ngIf="templateMode === 'OVERRIDE'" class="select-container">
            <label class="input-label">Select Template:</label>
            <select class="ff-select" [(ngModel)]="selectedTemplateId">
              <option value="" disabled>-- Choose a template --</option>
              <option *ngFor="let t of templates" [value]="t.id">
                {{ t.name }} ({{ t.subject }})
              </option>
            </select>

            <label class="checkbox-label mt-2">
              <input type="checkbox" [(ngModel)]="setAsDefaultTemplate" />
              <span>Save this as default template for future sends</span>
            </label>
          </div>
        </div>

        <!-- Campaign Assignment Section -->
        <div class="section-card">
          <h3 class="section-heading">
            <mat-icon style="font-size:18px; width:18px; height:18px; color:#059669;">folder</mat-icon>
            Campaign Assignment
          </h3>

          <div class="radio-group">
            <label class="radio-label">
              <input type="radio" name="campaignMode" value="ORIGINAL" [(ngModel)]="campaignMode" />
              <span>Keep existing campaign associations</span>
            </label>
            <label class="radio-label">
              <input type="radio" name="campaignMode" value="OVERRIDE" [(ngModel)]="campaignMode" />
              <span>Target specific campaign</span>
            </label>
          </div>

          <div *ngIf="campaignMode === 'OVERRIDE'" class="select-container">
            <label class="input-label">Select Target Campaign:</label>
            <select class="ff-select" [(ngModel)]="selectedCampaignId">
              <option value="" disabled>-- Choose a campaign --</option>
              <option *ngFor="let c of campaigns" [value]="c.id">
                {{ c.name }} ({{ c.totalEmails }} total)
              </option>
            </select>
          </div>
        </div>

        <!-- Execution Options -->
        <div class="section-card border-amber">
          <label class="checkbox-label bold">
            <input type="checkbox" [(ngModel)]="ignoreCooldown" />
            <span>Override Cooldown Restrictions & Send All Immediately</span>
          </label>
          <p class="help-text">
            Bypasses restriction cooldown timer and dispatches all eligible candidates without delay.
          </p>
        </div>
      </mat-dialog-content>

      <mat-dialog-actions align="end" class="dialog-actions">
        <button class="ff-btn outline" (click)="cancel()">Cancel</button>
        <button
          class="ff-btn primary"
          [disabled]="submitting || (templateMode === 'OVERRIDE' && !selectedTemplateId) || (campaignMode === 'OVERRIDE' && !selectedCampaignId)"
          (click)="submit()"
        >
          <mat-spinner *ngIf="submitting" diameter="16" style="margin-right:6px;" />
          <mat-icon *ngIf="!submitting">send</mat-icon>
          Dispatch {{ data.eligibleCount }} Emails
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [`
    .dialog-container { padding: 8px 4px; }
    .dialog-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; border-bottom: 1px solid #f3f4f6; }
    .dialog-title { font-size: 1.15rem; font-weight: 600; color: #111827; margin: 0; display: flex; align-items: center; gap: 8px; }
    .dialog-subtitle { font-size: 0.9rem; color: #4b5563; margin: 12px 0 16px 0; }
    .section-card { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; margin-bottom: 14px; }
    .section-card.border-amber { border-color: #fcd34d; background: #fffbeb; }
    .section-heading { font-size: 0.92rem; font-weight: 600; color: #374151; margin: 0 0 10px 0; display: flex; align-items: center; gap: 6px; }
    .radio-group { display: flex; flex-direction: column; gap: 8px; }
    .radio-label { display: flex; align-items: center; gap: 8px; font-size: 0.88rem; color: #1f2937; cursor: pointer; }
    .select-container { margin-top: 10px; padding-top: 10px; border-top: 1px dashed #d1d5db; }
    .input-label { font-size: 0.82rem; font-weight: 500; color: #4b5563; display: block; margin-bottom: 4px; }
    .ff-select { width: 100%; padding: 8px 12px; border-radius: 6px; border: 1px solid #d1d5db; font-size: 0.88rem; outline: none; background: #ffffff; }
    .checkbox-label { display: flex; align-items: center; gap: 8px; font-size: 0.88rem; color: #1f2937; cursor: pointer; }
    .checkbox-label.bold { font-weight: 600; color: #92400e; }
    .mt-2 { margin-top: 8px; }
    .help-text { font-size: 0.8rem; color: #92400e; margin: 4px 0 0 24px; }
    .dialog-actions { padding-top: 12px; gap: 8px; }
  `]
})
export class SendAllEligibleDialogComponent implements OnInit {
  templateMode: 'ORIGINAL' | 'OVERRIDE' = 'ORIGINAL';
  campaignMode: 'ORIGINAL' | 'OVERRIDE' = 'ORIGINAL';

  selectedTemplateId = '';
  selectedCampaignId = '';
  setAsDefaultTemplate = false;
  ignoreCooldown = false;
  submitting = false;

  templates: EmailTemplate[] = [];
  campaigns: Campaign[] = [];

  constructor(
    public dialogRef: MatDialogRef<SendAllEligibleDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: SendAllEligibleDialogData,
    private svc: EmailSenderService
  ) {}

  ngOnInit(): void {
    this.svc.getTemplates().subscribe(res => {
      if (res?.data?.content) {
        this.templates = res.data.content;
      }
    });
    this.svc.getCampaigns().subscribe(res => {
      if (res?.data?.content) {
        this.campaigns = res.data.content;
      }
    });
  }

  cancel(): void {
    this.dialogRef.close();
  }

  submit(): void {
    const result: SendAllEligibleDialogResult = {
      overrideTemplateId: this.templateMode === 'OVERRIDE' ? this.selectedTemplateId : undefined,
      overrideCampaignId: this.campaignMode === 'OVERRIDE' ? this.selectedCampaignId : undefined,
      ignoreCooldown: this.ignoreCooldown,
      setAsDefaultTemplate: this.setAsDefaultTemplate
    };
    this.dialogRef.close(result);
  }
}

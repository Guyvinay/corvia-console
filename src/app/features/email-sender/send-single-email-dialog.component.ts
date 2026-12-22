import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { EmailSenderService } from './services/email-sender.service';
import { EmailTemplate, SingleEmailRequest } from './email-sender.models';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

@Component({
  selector: 'app-send-single-email-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
  ],
  template: `
    <div class="dialog-container">
      <!-- Header -->
      <div class="dialog-header">
        <h2 class="dialog-title">
          <mat-icon>send</mat-icon> Send Single Email
        </h2>
        <button class="icon-btn" (click)="cancel()" [disabled]="sending">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Body -->
      <div class="dialog-body">
        <p class="dialog-desc">
          Send an individual email directly using a template or write custom content on the fly.
        </p>

        <!-- 1. Recipient Details -->
        <div class="section">
          <label class="section-label">
            <mat-icon>person</mat-icon> Recipient Details
          </label>
          <div class="grid-3">
            <div class="field-group">
              <label class="field-label">Email Address *</label>
              <input
                type="email"
                class="ff-input"
                [(ngModel)]="recipientEmail"
                placeholder="e.g. hr@company.com"
                required
                [disabled]="sending"
              />
            </div>
            <div class="field-group">
              <label class="field-label">Recipient Name</label>
              <input
                type="text"
                class="ff-input"
                [(ngModel)]="recipientName"
                placeholder="e.g. John Doe"
                [disabled]="sending"
              />
            </div>
            <div class="field-group">
              <label class="field-label">Company Name</label>
              <input
                type="text"
                class="ff-input"
                [(ngModel)]="companyName"
                placeholder="e.g. Acme Corp"
                [disabled]="sending"
              />
            </div>
          </div>
        </div>

        <!-- 2. Content Mode -->
        <div class="section">
          <label class="section-label">
            <mat-icon>tune</mat-icon> Content Mode
          </label>
          <div class="mode-selector">
            <label class="mode-option" [class.selected]="mode === 'TEMPLATE'">
              <input
                type="radio"
                name="emailMode"
                value="TEMPLATE"
                [(ngModel)]="mode"
                [disabled]="sending"
              />
              <span class="mode-text">Use Predefined Template</span>
            </label>

            <label class="mode-option" [class.selected]="mode === 'CUSTOM'">
              <input
                type="radio"
                name="emailMode"
                value="CUSTOM"
                [(ngModel)]="mode"
                [disabled]="sending"
              />
              <span class="mode-text">Custom Mail (Write Subject & Body)</span>
            </label>
          </div>
        </div>

        <!-- Template Mode Options -->
        <div *ngIf="mode === 'TEMPLATE'" class="section">
          <label class="section-label">
            <mat-icon>description</mat-icon> Select Email Template *
          </label>
          <select
            class="ff-select"
            [(ngModel)]="selectedTemplateId"
            (change)="onTemplateSelect()"
            [disabled]="sending || loadingTemplates"
          >
            <option value="" disabled>-- Choose a Template --</option>
            <option *ngFor="let t of templates" [value]="t.id">
              {{ t.name }}
            </option>
          </select>

          <!-- Live Preview -->
          <div *ngIf="selectedTemplate" class="preview-card">
            <div class="preview-header">
              <span class="preview-tag">Subject Preview</span>
              <span class="preview-subject">{{ getRenderedSubject() }}</span>
            </div>
            <div class="preview-body" [innerHTML]="getRenderedBody()"></div>
          </div>
        </div>

        <!-- Custom Mode Options -->
        <div *ngIf="mode === 'CUSTOM'" class="section space-y-3">
          <div class="field-group">
            <label class="field-label">Subject Line *</label>
            <input
              type="text"
              class="ff-input"
              [(ngModel)]="customSubject"
              placeholder="e.g. Application for Java Full Stack Developer Role"
              required
              [disabled]="sending"
            />
          </div>

          <div class="field-group">
            <label class="field-label">Mail Body (HTML / Text) *</label>
            <textarea
              class="ff-textarea"
              rows="6"
              [(ngModel)]="customBodyHtml"
              placeholder="Dear hiring team, I hope you are doing well..."
              required
              [disabled]="sending"
            ></textarea>
          </div>
        </div>

        <!-- Immediate Send Option -->
        <div class="send-option-card">
          <label class="checkbox-label">
            <input
              type="checkbox"
              [(ngModel)]="sendImmediately"
              [disabled]="sending || scheduleForLater"
            />
            <span>Send Email Immediately via RMQ / SMTP</span>
          </label>
          <span class="badge" [class.badge--send]="sendImmediately && !scheduleForLater" [class.badge--draft]="!sendImmediately || scheduleForLater">
            {{ scheduleForLater ? 'Scheduled' : (sendImmediately ? 'Immediate Send' : 'Save as Draft') }}
          </span>
        </div>

        <!-- Schedule for Later Option -->
        <div class="send-option-card flex-col">
          <div class="flex-between">
            <label class="checkbox-label">
              <input
                type="checkbox"
                [(ngModel)]="scheduleForLater"
                (change)="onScheduleToggle()"
                [disabled]="sending"
              />
              <span>⏰ Schedule for later</span>
            </label>
            <span *ngIf="scheduleForLater" class="badge badge--scheduled">
              Scheduled
            </span>
          </div>

          <div *ngIf="scheduleForLater" class="schedule-picker-container">
            <label class="field-label">Delivery Date & Time *</label>
            <input
              type="datetime-local"
              class="ff-input"
              [(ngModel)]="scheduledDateTime"
              [disabled]="sending"
              required
            />
          </div>
        </div>

        <!-- Error Message -->
        <div *ngIf="errorMessage" class="error-banner">
          <mat-icon>error_outline</mat-icon> {{ errorMessage }}
        </div>
      </div>

      <!-- Actions -->
      <div class="dialog-actions">
        <button class="ff-btn outline" (click)="cancel()" [disabled]="sending">Cancel</button>
        <button
          class="ff-btn primary"
          (click)="submit()"
          [disabled]="sending || !isFormValid()"
        >
          <mat-spinner *ngIf="sending" diameter="18"></mat-spinner>
          <mat-icon *ngIf="!sending">send</mat-icon>
          <span>{{ scheduleForLater ? 'Schedule Email' : (sendImmediately ? 'Send Email Now' : 'Save Email') }}</span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    .dialog-container {
      padding: 24px;
      font-family: inherit;
      color: #1e293b;
      max-width: 650px;
    }
    .dialog-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 14px;
      border-bottom: 1px solid #e2e8f0;
    }
    .dialog-title {
      font-size: 18px;
      font-weight: 700;
      color: #0f172a;
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      mat-icon { color: #4f46e5; }
    }
    .icon-btn {
      border: none;
      background: transparent;
      cursor: pointer;
      color: #64748b;
      display: flex;
      align-items: center;
      padding: 4px;
      border-radius: 6px;
      &:hover { background: #f1f5f9; color: #0f172a; }
    }
    .dialog-body {
      padding: 16px 0;
      max-height: 68vh;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .dialog-desc {
      font-size: 13px;
      color: #64748b;
      margin: 0;
    }
    .section {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .section-label {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #475569;
      display: flex;
      align-items: center;
      gap: 6px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #6366f1; }
    }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      @media (max-width: 640px) { grid-template-columns: 1fr; }
    }
    .field-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .field-label {
      font-size: 12px;
      font-weight: 600;
      color: #334155;
    }
    .ff-input, .ff-select, .ff-textarea {
      width: 100%;
      box-sizing: border-box;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      font-size: 13px;
      outline: none;
      background: #fff;
      transition: all 0.15s ease;
      &:focus { border-color: #6366f1; box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.12); }
      &:disabled { background: #f8fafc; color: #94a3b8; }
    }
    .ff-textarea {
      resize: vertical;
      font-family: inherit;
    }
    .mode-selector {
      display: flex;
      gap: 16px;
      background: #f8fafc;
      padding: 10px 14px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
    }
    .mode-option {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
      color: #334155;
      &.selected { color: #4f46e5; font-weight: 600; }
      input[type="radio"] { accent-color: #4f46e5; }
    }
    .preview-card {
      margin-top: 10px;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow: hidden;
      background: #fff;
    }
    .preview-header {
      background: #f1f5f9;
      padding: 8px 12px;
      font-size: 12px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      border-bottom: 1px solid #e2e8f0;
    }
    .preview-tag {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      color: #6366f1;
    }
    .preview-subject {
      font-weight: 600;
      color: #0f172a;
    }
    .preview-body {
      padding: 12px;
      font-size: 12.5px;
      color: #334155;
      max-height: 180px;
      overflow-y: auto;
      background: #fafafa;
      line-height: 1.5;
    }
    .send-option-card {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #f8fafc;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
    }
    .checkbox-label {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 600;
      color: #1e293b;
      cursor: pointer;
      input[type="checkbox"] { accent-color: #4f46e5; width: 16px; height: 16px; }
    }
    .flex-col { flex-direction: column; align-items: stretch !important; gap: 8px; }
    .flex-between { display: flex; justify-content: space-between; align-items: center; width: 100%; }
    .schedule-picker-container { margin-top: 6px; padding-top: 8px; border-top: 1px dashed #cbd5e1; display: flex; flex-direction: column; gap: 4px; }
    .badge {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 12px;
      text-transform: uppercase;
      &--send { background: #dcfce7; color: #15803d; }
      &--draft { background: #fef3c7; color: #b45309; }
      &--scheduled { background: #e0e7ff; color: #4338ca; }
    }
    .error-banner {
      background: #fef2f2;
      color: #dc2626;
      font-size: 12.5px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid #fecaca;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 16px;
      border-top: 1px solid #e2e8f0;
    }
    .ff-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 36px;
      padding: 0 16px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      border: none;
      transition: all 0.15s ease;
      &.outline {
        background: #fff;
        border: 1px solid #cbd5e1;
        color: #475569;
        &:hover { background: #f8fafc; border-color: #94a3b8; }
      }
      &.primary {
        background: #4f46e5;
        color: #fff;
        &:hover { background: #4338ca; }
        &:disabled { background: #a5b4fc; cursor: not-allowed; }
      }
    }
    .space-y-3 { display: flex; flex-direction: column; gap: 12px; }
  `]
})
export class SendSingleEmailDialogComponent implements OnInit {
  private dialogRef = inject(MatDialogRef<SendSingleEmailDialogComponent>);
  private emailService = inject(EmailSenderService);
  private sanitizer = inject(DomSanitizer);

  recipientEmail = '';
  recipientName = '';
  companyName = '';

  mode: 'TEMPLATE' | 'CUSTOM' = 'TEMPLATE';

  templates: EmailTemplate[] = [];
  selectedTemplateId = '';
  selectedTemplate?: EmailTemplate;
  loadingTemplates = false;

  customSubject = '';
  customBodyHtml = '';

  sendImmediately = true;
  scheduleForLater = false;
  scheduledDateTime = '';
  sending = false;
  errorMessage = '';

  onScheduleToggle(): void {
    if (this.scheduleForLater) {
      this.sendImmediately = false;
      const now = new Date(Date.now() + 3600_000);
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      this.scheduledDateTime = now.toISOString().slice(0, 16);
    } else {
      this.sendImmediately = true;
    }
  }

  ngOnInit(): void {
    this.loadTemplates();
  }

  loadTemplates(): void {
    this.loadingTemplates = true;
    this.emailService.getTemplates().subscribe({
      next: (res) => {
        this.loadingTemplates = false;
        if (res.data && res.data.content) {
          this.templates = res.data.content;
          if (this.templates.length > 0) {
            const defaultTpl = this.templates.find(t =>
              t.name.toLowerCase().includes('default') || t.name.toLowerCase().includes('java')
            ) || this.templates[0];
            this.selectedTemplateId = defaultTpl.id;
            this.selectedTemplate = defaultTpl;
          }
        }
      },
      error: (err) => {
        this.loadingTemplates = false;
        console.error('Failed to load templates', err);
      }
    });
  }

  onTemplateSelect(): void {
    this.selectedTemplate = this.templates.find(t => t.id === this.selectedTemplateId);
  }

  getRenderedSubject(): string {
    if (!this.selectedTemplate) return '';
    let sub = this.selectedTemplate.subject || '';
    const nameVal = this.recipientName.trim() || 'Hiring Team';
    const compVal = this.companyName.trim() || 'Target Company';

    sub = sub.replace(/\[\[\$\{company\}\]\]/g, compVal)
             .replace(/\{\{company\}\}/g, compVal)
             .replace(/\$\{company\}/g, compVal)
             .replace(/\[\[\$\{name\}\]\]/g, nameVal)
             .replace(/\{\{name\}\}/g, nameVal)
             .replace(/\$\{name\}/g, nameVal);
    return sub;
  }

  getRenderedBody(): SafeHtml {
    if (!this.selectedTemplate) return '';
    let body = this.selectedTemplate.bodyHtml || '';
    const nameVal = this.recipientName.trim() || 'Hiring Manager';
    const compVal = this.companyName.trim() || 'Target Company';

    body = body.replace(/\[\[\$\{name\}\]\]/g, nameVal)
               .replace(/\{\{name\}\}/g, nameVal)
               .replace(/\$\{name\}/g, nameVal)
               .replace(/\[\[\$\{company\}\]\]/g, compVal)
               .replace(/\{\{company\}\}/g, compVal)
               .replace(/\$\{company\}/g, compVal);

    return this.sanitizer.bypassSecurityTrustHtml(body);
  }

  isFormValid(): boolean {
    if (!this.recipientEmail || !this.recipientEmail.includes('@')) return false;
    if (this.scheduleForLater && !this.scheduledDateTime) return false;
    if (this.mode === 'CUSTOM') {
      return !!this.customSubject.trim() && !!this.customBodyHtml.trim();
    }
    return !!this.selectedTemplateId;
  }

  cancel(): void {
    this.dialogRef.close();
  }

  submit(): void {
    if (!this.isFormValid()) return;

    this.sending = true;
    this.errorMessage = '';

    let scheduledAtMs: number | undefined = undefined;
    if (this.scheduleForLater && this.scheduledDateTime) {
      scheduledAtMs = new Date(this.scheduledDateTime).getTime();
    }

    const payload: SingleEmailRequest = {
      email: this.recipientEmail.trim(),
      name: this.recipientName.trim(),
      company: this.companyName.trim(),
      mode: this.mode,
      templateId: this.mode === 'TEMPLATE' ? this.selectedTemplateId : undefined,
      customSubject: this.mode === 'CUSTOM' ? this.customSubject.trim() : undefined,
      customBodyHtml: this.mode === 'CUSTOM' ? this.customBodyHtml.trim() : undefined,
      sendImmediately: this.scheduleForLater ? false : this.sendImmediately,
      scheduledAt: scheduledAtMs
    };

    this.emailService.sendSingleEmail(payload).subscribe({
      next: (res) => {
        this.sending = false;
        this.dialogRef.close(res.data);
      },
      error: (err) => {
        this.sending = false;
        this.errorMessage = err?.error?.message || err?.message || 'Failed to send single email';
      }
    });
  }
}

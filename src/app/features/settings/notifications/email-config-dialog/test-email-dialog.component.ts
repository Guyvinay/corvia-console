import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { SettingsService } from '../../services/settings.service';
import { EmailProviderConfig, TestEmailResponse } from '../../settings.models';

export interface TestEmailDialogData {
  provider: EmailProviderConfig;
}

@Component({
  selector: 'app-test-email-dialog',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatDialogModule,
    MatIconModule, MatButtonModule, MatProgressSpinnerModule,
  ],
  template: `
<div class="test-dialog">
  <div class="test-dialog__header">
    <div class="test-dialog__icon">
      <mat-icon>send</mat-icon>
    </div>
    <div>
      <h2 class="test-dialog__title">Send test email</h2>
      <p class="test-dialog__sub">Test "{{ data.provider.name }}" by sending a sample message</p>
    </div>
    <button mat-icon-button class="close-btn" (click)="close()"><mat-icon>close</mat-icon></button>
  </div>

  <!-- Result -->
  <div *ngIf="result" class="test-result" [class.test-result--ok]="result.success" [class.test-result--err]="!result.success">
    <mat-icon>{{ result.success ? 'check_circle' : 'error_outline' }}</mat-icon>
    <div>
      <div class="test-result__title">{{ result.success ? 'Email sent successfully!' : 'Delivery failed' }}</div>
      <div class="test-result__msg">{{ result.message }}</div>
      <div class="test-result__dur" *ngIf="result.durationMs">Completed in {{ result.durationMs }}ms</div>
    </div>
  </div>

  <div class="test-dialog__body" [formGroup]="form">
    <div class="form-group">
      <label class="ff-label">Recipient address <span class="req">*</span></label>
      <input class="ff-input" type="email" formControlName="toAddress" placeholder="you@example.com" autocomplete="email" />
      <span class="field-hint">A test email will be sent from <strong>{{ data.provider.fromAddress }}</strong> to this address.</span>
      <span class="field-error" *ngIf="f['toAddress'].invalid && f['toAddress'].touched">Enter a valid email address.</span>
    </div>
  </div>

  <div class="test-dialog__footer">
    <button class="ff-btn ghost sm" (click)="close()">Close</button>
    <button class="ff-btn primary" (click)="send()" [disabled]="form.invalid || sending">
      <mat-spinner *ngIf="sending" diameter="14" />
      {{ sending ? 'Sending…' : 'Send test' }}
    </button>
  </div>
</div>
  `,
  styles: [`
    .test-dialog {
      width: 420px;
      display: flex;
      flex-direction: column;

      &__header {
        display: flex; align-items: flex-start; gap: 12px;
        padding: 18px 20px 14px; border-bottom: 0.5px solid var(--ff-border);
      }

      &__icon {
        width: 36px; height: 36px; border-radius: var(--r-md);
        background: var(--ff-accent-light); display: flex; align-items: center; justify-content: center;
        flex-shrink: 0;
        mat-icon { font-size: 18px; width: 18px; height: 18px; color: var(--ff-accent); }
      }

      &__title { font-size: 14px; font-weight: 500; color: var(--ff-text-primary); margin: 0 0 3px; }
      &__sub   { font-size: 12px; color: var(--ff-text-secondary); margin: 0; }

      &__body  { padding: 16px 20px; display: flex; flex-direction: column; gap: 12px; }

      &__footer {
        display: flex; align-items: center; justify-content: flex-end; gap: 10px;
        padding: 12px 20px; border-top: 0.5px solid var(--ff-border);
      }
    }

    .close-btn { color: var(--ff-text-tertiary) !important; margin: -4px -8px 0 0; flex-shrink: 0; }

    .test-result {
      display: flex; align-items: flex-start; gap: 10px;
      margin: 12px 20px 0;
      padding: 12px 14px;
      border-radius: var(--r-lg);
      font-size: 13px;

      mat-icon { font-size: 20px; width: 20px; height: 20px; flex-shrink: 0; margin-top: 1px; }

      &--ok  { background: #f0fdf4; border: 0.5px solid #86efac; mat-icon { color: #16a34a; } }
      &--err { background: #fef2f2; border: 0.5px solid #fca5a5; mat-icon { color: #dc2626; } }

      &__title { font-weight: 500; color: var(--ff-text-primary); margin-bottom: 3px; }
      &__msg   { font-size: 12.5px; color: var(--ff-text-secondary); line-height: 1.5; }
      &__dur   { font-size: 11.5px; color: var(--ff-text-tertiary); margin-top: 4px; }
    }

    .form-group { display: flex; flex-direction: column; gap: 5px; }
    .field-hint  { font-size: 11.5px; color: var(--ff-text-tertiary); line-height: 1.5; strong { font-weight: 500; } }
    .field-error { font-size: 11.5px; color: #dc2626; }
    .req { color: #dc2626; margin-left: 2px; }
  `],
})
export class TestEmailDialogComponent {
  sending = false;
  result: TestEmailResponse | null = null;

  form: FormGroup;

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<TestEmailDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: TestEmailDialogData,
    private svc: SettingsService,
  ) {
    this.form = this.fb.group({
      toAddress: ['', [Validators.required, Validators.email]],
    });
  }

  get f() { return this.form.controls; }

  send(): void {
    if (this.form.invalid || this.sending) return;
    this.sending = true;
    this.result  = null;
    this.svc.testEmailProvider(this.data.provider.id, { toAddress: this.form.value.toAddress }).subscribe({
      next: r => { this.result = r; this.sending = false; },
      error: err => {
        this.result  = { success: false, message: err?.error?.message ?? 'Connection failed. Check your SMTP settings.' };
        this.sending = false;
      },
    });
  }

  close(): void { this.dialogRef.close(); }
}

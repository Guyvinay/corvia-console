import { Component, Inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { SettingsService } from '../../services/settings.service';
import {
  MfaMethodType, MfaMethod, TotpSetupResponse, SecurityQuestion,
} from '../../settings.models';

export interface MfaSetupDialogData {
  type: MfaMethodType;
}

type SetupStep = 'configure' | 'verify' | 'done';

@Component({
  selector: 'app-mfa-setup',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatDialogModule,
    MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
  ],
  templateUrl: './mfa-setup.component.html',
  styleUrls: ['./mfa-setup.component.scss'],
})
export class MfaSetupComponent implements OnInit {
  step: SetupStep = 'configure';
  loading   = false;
  verifying = false;

  // TOTP
  totpSetup: TotpSetupResponse | null = null;
  totpForm!: FormGroup;

  // Email OTP
  emailForm!:      FormGroup;
  emailOtpForm!:   FormGroup;
  emailSent = false;

  // SMS OTP
  smsForm!:     FormGroup;
  smsOtpForm!:  FormGroup;
  smsSent = false;

  // Security questions
  availableQuestions: SecurityQuestion[] = [];
  questionsForm!: FormGroup;
  readonly QUESTION_COUNT = 3;

  enrolledMethod: MfaMethod | null = null;

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<MfaSetupComponent>,
    @Inject(MAT_DIALOG_DATA) public data: MfaSetupDialogData,
    private svc: SettingsService,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.buildForms();
    if (this.type === 'TOTP') this.initTotp();
    if (this.type === 'SECURITY_QUESTIONS') this.loadQuestions();
  }

  get type(): MfaMethodType { return this.data.type; }

  private buildForms(): void {
    this.totpForm     = this.fb.group({ code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]], deviceName: ['My Authenticator', Validators.required] });
    this.emailForm    = this.fb.group({ email: ['', [Validators.required, Validators.email]] });
    this.emailOtpForm = this.fb.group({ code:  ['', [Validators.required, Validators.pattern(/^\d{6}$/)]] });
    this.smsForm      = this.fb.group({ countryCode: ['+91', Validators.required], phoneNumber: ['', [Validators.required, Validators.pattern(/^\d{7,15}$/)]] });
    this.smsOtpForm   = this.fb.group({ code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]] });
    this.questionsForm = this.fb.group({
      answers: this.fb.array(
        Array.from({ length: this.QUESTION_COUNT }, () =>
          this.fb.group({ questionId: ['', Validators.required], answer: ['', [Validators.required, Validators.minLength(2)]] })
        )
      ),
    });
  }

  get answersArray(): FormArray { return this.questionsForm.get('answers') as FormArray; }
  get answerGroups(): FormGroup[] { return this.answersArray.controls as FormGroup[]; }

  // ── TOTP ──────────────────────────────────────────────────────────────────

  private initTotp(): void {
    this.loading = true;
    this.svc.initTotpSetup().subscribe({
      next: setup => { this.totpSetup = setup; this.loading = false; },
      error: () => { this.loading = false; this.snackBar.open('Failed to initialise TOTP.', 'Dismiss', { duration: 4000 }); },
    });
  }

  verifyTotp(): void {
    if (this.totpForm.invalid || this.verifying) return;
    this.verifying = true;
    this.svc.verifyAndEnrollTotp({
      code: this.totpForm.value.code,
      deviceName: this.totpForm.value.deviceName,
    }).subscribe({
      next: method => { this.enrolledMethod = method; this.verifying = false; this.step = 'done'; },
      error: () => { this.verifying = false; this.snackBar.open('Invalid code. Try again.', 'Dismiss', { duration: 4000 }); },
    });
  }

  // ── Email OTP ─────────────────────────────────────────────────────────────

  sendEmailOtp(): void {
    if (this.emailForm.invalid || this.loading) return;
    this.loading = true;
    this.svc.initEmailOtpSetup({ email: this.emailForm.value.email }).subscribe({
      next: () => { this.emailSent = true; this.loading = false; this.step = 'verify'; },
      error: () => { this.loading = false; this.snackBar.open('Failed to send code.', 'Dismiss', { duration: 4000 }); },
    });
  }

  verifyEmailOtp(): void {
    if (this.emailOtpForm.invalid || this.verifying) return;
    this.verifying = true;
    this.svc.verifyEmailOtp({ code: this.emailOtpForm.value.code }).subscribe({
      next: method => { this.enrolledMethod = method; this.verifying = false; this.step = 'done'; },
      error: () => { this.verifying = false; this.snackBar.open('Invalid code.', 'Dismiss', { duration: 4000 }); },
    });
  }

  // ── SMS OTP ───────────────────────────────────────────────────────────────

  sendSmsOtp(): void {
    if (this.smsForm.invalid || this.loading) return;
    this.loading = true;
    const v = this.smsForm.value;
    this.svc.initSmsOtpSetup({ countryCode: v.countryCode, phoneNumber: v.phoneNumber }).subscribe({
      next: () => { this.smsSent = true; this.loading = false; this.step = 'verify'; },
      error: () => { this.loading = false; this.snackBar.open('Failed to send SMS.', 'Dismiss', { duration: 4000 }); },
    });
  }

  verifySmsOtp(): void {
    if (this.smsOtpForm.invalid || this.verifying) return;
    this.verifying = true;
    this.svc.verifySmsOtp({ code: this.smsOtpForm.value.code }).subscribe({
      next: method => { this.enrolledMethod = method; this.verifying = false; this.step = 'done'; },
      error: () => { this.verifying = false; this.snackBar.open('Invalid code.', 'Dismiss', { duration: 4000 }); },
    });
  }

  // ── Security Questions ────────────────────────────────────────────────────

  private loadQuestions(): void {
    this.loading = true;
    this.svc.getSecurityQuestions().subscribe({
      next: q => { this.availableQuestions = q; this.loading = false; },
      error: () => { this.loading = false; },
    });
  }

  availableQuestionsFor(index: number): SecurityQuestion[] {
    const selectedIds = this.answerGroups
      .map((g, i) => i !== index ? g.value.questionId : null)
      .filter(Boolean);
    return this.availableQuestions.filter(q => !selectedIds.includes(q.id));
  }

  saveSecurityQuestions(): void {
    if (this.questionsForm.invalid || this.verifying) return;
    this.verifying = true;
    const answers = this.answerGroups.map(g => ({
      questionId: g.value.questionId,
      answer: g.value.answer.trim(),
    }));
    this.svc.enrollSecurityQuestions({ answers }).subscribe({
      next: method => { this.enrolledMethod = method; this.verifying = false; this.step = 'done'; },
      error: () => { this.verifying = false; this.snackBar.open('Failed to save answers.', 'Dismiss', { duration: 4000 }); },
    });
  }

  // ── Common ────────────────────────────────────────────────────────────────

  close(result?: MfaMethod): void { this.dialogRef.close(result ?? this.enrolledMethod); }

  get typeInfo(): { icon: string; label: string; desc: string } {
    return {
      TOTP:               { icon: 'qr_code_2',      label: 'Authenticator app',    desc: 'Use Google Authenticator, Authy or any TOTP app' },
      EMAIL_OTP:          { icon: 'mail_outline',    label: 'Email OTP',            desc: 'Receive a one-time code to your email address' },
      SMS_OTP:            { icon: 'sms',             label: 'SMS OTP',              desc: 'Receive a one-time code via text message' },
      SECURITY_QUESTIONS: { icon: 'help_outline',    label: 'Security questions',   desc: 'Answer personal questions to verify your identity' },
      HARDWARE_KEY:       { icon: 'usb',             label: 'Hardware security key', desc: 'Use a FIDO2 / WebAuthn hardware key' },
    }[this.type];
  }
}
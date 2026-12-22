import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTabsModule } from '@angular/material/tabs';

import { SettingsService } from '../../services/settings.service';
import { CreateEmailProviderRequest, EmailProviderConfig, EmailProviderPreset, EmailProviderType } from '../../settings.models';
import { AuthService } from '../../../../core/services/auth.service';

export interface EmailConfigDialogData {
  provider: EmailProviderConfig | null;
}

const PRESETS: EmailProviderPreset[] = [
  {
    type: 'SMTP',
    label: 'Custom SMTP',
    icon: 'dns',
    defaults: {
      host: '', port: 587, auth: true,
      startTls: true, startTlsRequired: true,
      connectionTimeout: 5000, timeout: 5000, writeTimeout: 5000,
      poolEnabled: false, poolSize: 5,
    },
  },
  {
    type: 'GMAIL',
    label: 'Gmail',
    icon: 'mail',
    defaults: {
      host: 'smtp.gmail.com', port: 587, auth: true,
      startTls: true, startTlsRequired: true,
      connectionTimeout: 5000, timeout: 5000, writeTimeout: 5000,
      poolEnabled: false, poolSize: 5,
    },
  },
  {
    type: 'AWS_SES',
    label: 'AWS SES',
    icon: 'cloud',
    defaults: {
      host: 'email-smtp.us-east-1.amazonaws.com', port: 587, auth: true,
      startTls: true, startTlsRequired: true,
      connectionTimeout: 5000, timeout: 5000, writeTimeout: 5000,
      poolEnabled: false, poolSize: 5,
    },
  },
];

@Component({
  selector: 'app-email-config-dialog',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatDialogModule,
    MatIconModule, MatButtonModule, MatProgressSpinnerModule,
    MatSnackBarModule, MatSlideToggleModule, MatTabsModule,
  ],
  templateUrl: './email-config-dialog.component.html',
  styleUrls: ['./email-config-dialog.component.scss'],
})
export class EmailConfigDialogComponent implements OnInit {
  saving = false;
  activeTab = 0;
  showPassword = false;
  showAdvanced = false;

  form!: FormGroup;
  selectedPreset: EmailProviderPreset = PRESETS[0];
  readonly presets = PRESETS;

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<EmailConfigDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: EmailConfigDialogData,
    private svc: SettingsService,
    private snackBar: MatSnackBar,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    const p = this.data.provider;
    if (p) {
      this.selectedPreset = PRESETS.find(pr => pr.type === p.type) ?? PRESETS[0];
    }

    this.buildForm(p);
  }

  private buildForm(p: EmailProviderConfig | null): void {
    const preset = this.selectedPreset.defaults;
    this.form = this.fb.group({
      // Basic
      name:        [p?.name ?? '',          [Validators.required, Validators.maxLength(80)]],
      type:        [p?.type ?? 'SMTP',      Validators.required],
      fromAddress: [p?.fromAddress ?? '',   [Validators.required, Validators.email]],
      fromName:    [p?.fromName ?? ''],

      // Connection
      host:     [p?.host ?? preset.host,    Validators.required],
      port:     [p?.port ?? preset.port,    [Validators.required, Validators.min(1), Validators.max(65535)]],
      username: [p?.username ?? '',         Validators.required],
      password: ['',                        p ? [] : [Validators.required]], // required on create only

      // Auth flags
      auth:             [p?.auth             ?? preset.auth],
      startTls:         [p?.startTls         ?? preset.startTls],
      startTlsRequired: [p?.startTlsRequired ?? preset.startTlsRequired],

      // Advanced
      connectionTimeout: [p?.connectionTimeout ?? preset.connectionTimeout, [Validators.required, Validators.min(100)]],
      timeout:           [p?.timeout           ?? preset.timeout,           [Validators.required, Validators.min(100)]],
      writeTimeout:      [p?.writeTimeout      ?? preset.writeTimeout,      [Validators.required, Validators.min(100)]],
      poolEnabled:       [p?.poolEnabled       ?? preset.poolEnabled],
      poolSize:          [p?.poolSize          ?? preset.poolSize,          [Validators.min(1), Validators.max(50)]],
    });

    // Update pool size validators reactively
    this.form.get('poolEnabled')!.valueChanges.subscribe(enabled => {
      const ctrl = this.form.get('poolSize')!;
      if (enabled) ctrl.setValidators([Validators.required, Validators.min(1), Validators.max(50)]);
      else         ctrl.clearValidators();
      ctrl.updateValueAndValidity();
    });
  }

  selectPreset(preset: EmailProviderPreset): void {
    this.selectedPreset = preset;
    const d = preset.defaults;
    this.form.patchValue({
      type:             preset.type,
      host:             d.host,
      port:             d.port,
      auth:             d.auth,
      startTls:         d.startTls,
      startTlsRequired: d.startTlsRequired,
      connectionTimeout: d.connectionTimeout,
      timeout:           d.timeout,
      writeTimeout:      d.writeTimeout,
      poolEnabled:       d.poolEnabled,
      poolSize:          d.poolSize,
    });
  }

  get isEdit(): boolean { return !!this.data.provider; }
  get f() { return this.form.controls; }

  save(): void {
    if (this.form.invalid || this.saving) return;
    this.saving = true;
    const v = this.form.value;

    const payload: CreateEmailProviderRequest = {
      tenantId:          this.authService.currentUser.tenant.tenantId,
      name:              v.name.trim(),
      type:              v.type as EmailProviderType,
      host:              v.host.trim(),
      port:              +v.port,
      username:          v.username.trim(),
      password:          v.password,
      fromAddress:       v.fromAddress.trim(),
      fromName:          v.fromName?.trim() || undefined,
      auth:              v.auth,
      startTls:          v.startTls,
      startTlsRequired:  v.startTlsRequired,
      connectionTimeout: +v.connectionTimeout,
      timeout:           +v.timeout,
      writeTimeout:      +v.writeTimeout,
      poolEnabled:       v.poolEnabled,
      poolSize:          +v.poolSize,
    };

    const req$ = this.isEdit
      ? this.svc.updateEmailProvider(this.data.provider!.id, payload)
      : this.svc.createEmailProvider(payload);

    req$.subscribe({
      next: saved => { this.saving = false; this.dialogRef.close(saved); },
      error: (err) => {
        this.saving = false;
        const msg = err?.error?.message ?? 'Failed to save provider.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  close(): void { this.dialogRef.close(); }
}

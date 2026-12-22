import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { FormsModule } from '@angular/forms';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { forkJoin } from 'rxjs';

import { SettingsService } from '../services/settings.service';
import { TenantSecurityService, TenantSecuritySettings } from '../services/tenant-security.service';
import {
  MfaMethod, MfaPolicy, MfaMethodType, MfaEnforcement,
  SamlConfiguration,
} from '../settings.models';
import { MfaSetupComponent, MfaSetupDialogData } from './mfa-setup/mfa-setup.component';
import { SamlSetupComponent } from './saml-setup/saml-setup.component';

interface MfaOption {
  type: MfaMethodType;
  icon: string;
  label: string;
  desc: string;
  color: string;
}

@Component({
  selector: 'app-security',
  standalone: true,
  imports: [
    CommonModule, MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
    MatDialogModule, MatMenuModule, MatSlideToggleModule,
    DragDropModule, FormsModule, MatInputModule, MatFormFieldModule
  ],
  templateUrl: './security.component.html',
  styleUrls: ['./security.component.scss'],
})
export class SecurityComponent implements OnInit {
  policy: MfaPolicy = {
    requireAny: false,
    methods: []
  };
  samlConfig: SamlConfiguration | null = null;
  loading = true;
  savingOrder = false;

  jwtSettings: TenantSecuritySettings = {
    accessTokenExpiryMinutes: 60,
    refreshTokenExpiryMinutes: 43200,
    enableTokenRotation: true,
  };
  savingJwt = false;

  readonly mfaOptions: MfaOption[] = [
    { type: 'TOTP',               icon: 'qr_code_2',      label: 'Authenticator App',     desc: 'Google Authenticator, Authy, or any TOTP app',  color: '#4338ca' },
    { type: 'EMAIL_OTP',          icon: 'mail_outline',    label: 'Email OTP',             desc: 'One-time code sent to your email address',       color: '#0891b2' },
    { type: 'SMS_OTP',            icon: 'sms',             label: 'Mobile OTP',            desc: 'One-time code sent via SMS to your phone',       color: '#16a34a' },
    { type: 'SECURITY_QUESTIONS', icon: 'help_outline',    label: 'Security Questions',    desc: 'Answer personal questions to verify identity',   color: '#d97706' },
    { type: 'HARDWARE_KEY',       icon: 'usb',             label: 'Hardware Key',          desc: 'FIDO2 / WebAuthn security key (coming soon)',    color: '#7c3aed' },
  ];

  constructor(
    private svc: SettingsService,
    private tenantSecSvc: TenantSecurityService,
    private snackBar: MatSnackBar,
    private dialog: MatDialog,
  ) {}

  ngOnInit(): void {
    this.load();
    this.loadJwtSettings();
  }

  private loadJwtSettings(): void {
    this.tenantSecSvc.getSecuritySettings().subscribe({
      next: (s) => (this.jwtSettings = s),
      error: (e) => console.warn('Could not fetch tenant security settings', e),
    });
  }

  saveJwtSettings(): void {
    this.savingJwt = true;
    this.tenantSecSvc.updateSecuritySettings(this.jwtSettings).subscribe({
      next: (s) => {
        this.jwtSettings = s;
        this.savingJwt = false;
        this.snackBar.open('JWT token expiry settings updated successfully', undefined, { duration: 3000 });
      },
      error: () => {
        this.savingJwt = false;
        this.snackBar.open('Failed to update JWT security settings', 'Dismiss', { duration: 4000 });
      }
    });
  }

  private load(): void {
    this.loading = true;
    forkJoin({
      policy: this.svc.getMfaPolicy(),
      saml:   this.svc.getSamlConfig(),
    }).subscribe({
      next: ({ policy, saml }) => {
        this.policy     = policy;
        this.samlConfig = saml;
        this.loading    = false;
      },
      error: () => {
        // SAML may 404 if not configured — try loading just policy
        this.svc.getMfaPolicy().subscribe({
          next: policy => { 
            this.policy = policy;
            this.loading = false; },
          error: () => { 
            this.loading = false;
          },
        });
      },
    });
  }

  // ── MFA Policy toggle ─────────────────────────────────────────────────────

  toggleRequireAny(val: boolean): void {
    this.svc.updateMfaPolicy(val).subscribe({
      next: p => {
        this.policy = p;
        this.snackBar.open(val ? 'MFA now required for all users' : 'MFA made optional', undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to update policy', 'Dismiss', { duration: 4000 }),
    });
  }

  // ── Add MFA ───────────────────────────────────────────────────────────────

  enrolledTypes(): MfaMethodType[] {
    return this.policy?.methods.map(m => m.type) ?? [];
  }

  canAdd(type: MfaMethodType): boolean {
    if (type === 'HARDWARE_KEY') return false; // coming soon
    return !this.enrolledTypes().includes(type);
  }

  addMfa(option: MfaOption): void {
    if (!this.canAdd(option.type)) return;
    const ref = this.dialog.open(MfaSetupComponent, {
      data: { type: option.type } as MfaSetupDialogData,
      panelClass: 'ff-dialog',
      width: '480px',
      disableClose: true,
    });
    ref.afterClosed().subscribe((method: MfaMethod | undefined) => {
      if (method && this.policy) {
        this.policy = { ...this.policy, methods: [...this.policy.methods, method] };
        this.snackBar.open(`${option.label} enrolled`, undefined, { duration: 3000 });
      }
    });
  }

  // ── Enforcement ───────────────────────────────────────────────────────────

  setEnforcement(method: MfaMethod, enforcement: MfaEnforcement): void {
    this.svc.updateMfaMethodEnforcement(method.id, enforcement).subscribe({
      next: updated => {
        this.replaceMethod(updated);
        this.snackBar.open('Enforcement updated', undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to update enforcement', 'Dismiss', { duration: 4000 }),
    });
  }

  // ── Drag-to-reorder ───────────────────────────────────────────────────────

  dropMethod(event: CdkDragDrop<MfaMethod[]>): void {
    if (!this.policy) return;
    const methods = [...this.policy.methods];
    moveItemInArray(methods, event.previousIndex, event.currentIndex);
    this.policy = { ...this.policy, methods };
    this.savingOrder = true;
    this.svc.reorderMfaMethods(methods.map(m => m.id)).subscribe({
      next: () => { this.savingOrder = false; },
      error: () => {
        this.savingOrder = false;
        this.snackBar.open('Failed to save order', 'Dismiss', { duration: 4000 });
      },
    });
  }

  // ── Remove ────────────────────────────────────────────────────────────────

  removeMethod(method: MfaMethod): void {
    this.svc.removeMfaMethod(method.id).subscribe({
      next: () => {
        if (this.policy) {
          this.policy = { ...this.policy, methods: this.policy.methods.filter(m => m.id !== method.id) };
        }
        this.snackBar.open('MFA method removed', undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to remove method', 'Dismiss', { duration: 4000 }),
    });
  }

  // ── SAML ──────────────────────────────────────────────────────────────────

  openSamlSetup(): void {
    const ref = this.dialog.open(SamlSetupComponent, {
      data: { config: this.samlConfig },
      panelClass: 'ff-dialog',
      width: '640px',
      maxHeight: '90vh',
      disableClose: false,
    });
    ref.afterClosed().subscribe((saved: SamlConfiguration | undefined) => {
      if (saved) {
        this.samlConfig = saved;
        this.snackBar.open('SAML configuration saved', undefined, { duration: 3000 });
      }
    });
  }

  deleteSaml(): void {
    this.svc.deleteSamlConfig().subscribe({
      next: () => {
        this.samlConfig = null;
        this.snackBar.open('SAML configuration removed', undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to remove SAML config', 'Dismiss', { duration: 4000 }),
    });
  }

  verifySaml(): void {
    this.svc.verifySamlConfig().subscribe({
      next: r => this.snackBar.open(r.success ? '✓ SAML verified' : r.message, r.success ? undefined : 'Dismiss', { duration: 4000 }),
      error: () => this.snackBar.open('Verification failed', 'Dismiss', { duration: 4000 }),
    });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private replaceMethod(updated: MfaMethod): void {
    if (!this.policy) return;
    this.policy = {
      ...this.policy,
      methods: this.policy.methods.map(m => m.id === updated.id ? updated : m),
    };
  }

  methodOption(type: MfaMethodType): MfaOption {
    return this.mfaOptions.find(o => o.type === type)!;
  }

  enforcementLabel(e: MfaEnforcement): string {
    return { DISABLED: 'Disabled', OPTIONAL: 'Optional', REQUIRED: 'Required' }[e];
  }

  enforcementClass(e: MfaEnforcement): string {
    return { DISABLED: 'badge--grey', OPTIONAL: 'badge--blue', REQUIRED: 'badge--green' }[e];
  }

  samlStatusClass(s: string): string {
    return { ACTIVE: 'badge--green', PENDING_VERIFICATION: 'badge--orange', ERROR: 'badge--red', NOT_CONFIGURED: 'badge--grey' }[s] ?? 'badge--grey';
  }

  methodMeta(m: MfaMethod): string {
    if (m.type === 'TOTP' && m.meta.deviceName) return m.meta.deviceName;
    if (m.type === 'EMAIL_OTP' && m.meta.maskedEmail) return m.meta.maskedEmail;
    if (m.type === 'SMS_OTP' && m.meta.maskedPhone) return m.meta.maskedPhone;
    if (m.type === 'SECURITY_QUESTIONS' && m.meta.questionCount) return `${m.meta.questionCount} questions set`;
    return '';
  }
}

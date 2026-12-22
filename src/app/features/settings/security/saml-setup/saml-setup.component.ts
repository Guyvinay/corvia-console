import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { SettingsService } from '../../services/settings.service';
import { SamlConfiguration, UpsertSamlRequest } from '../../settings.models';

export interface SamlSetupDialogData {
  config: SamlConfiguration | null;
}

@Component({
  selector: 'app-saml-setup',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatDialogModule,
    MatIconModule, MatButtonModule, MatProgressSpinnerModule,
    MatSnackBarModule, MatTabsModule, MatSlideToggleModule,
  ],
  templateUrl: './saml-setup.component.html',
  styleUrls: ['./saml-setup.component.scss'],
})
export class SamlSetupComponent implements OnInit {
  saving = false;
  activeTab = 0;
  showCert = false;

  form!: FormGroup;

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<SamlSetupComponent>,
    @Inject(MAT_DIALOG_DATA) public data: SamlSetupDialogData,
    private svc: SettingsService,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    const c = this.data.config;
    this.form = this.fb.group({
      // IdP settings
      idpEntityId:         [c?.idpEntityId ?? '',  [Validators.required]],
      idpSsoUrl:           [c?.idpSsoUrl ?? '',    [Validators.required, Validators.pattern(/^https?:\/\/.+/)]],
      idpX509Certificate:  [c?.idpX509Certificate ?? '', [Validators.required]],
      // Attribute mapping
      attrEmail:     [c?.attributeMapping?.email ?? 'email',     Validators.required],
      attrFirstName: [c?.attributeMapping?.firstName ?? 'firstName', Validators.required],
      attrLastName:  [c?.attributeMapping?.lastName ?? 'lastName',  Validators.required],
      attrRole:      [c?.attributeMapping?.role ?? ''],
      // Options
      forceAuthn:               [c?.forceAuthn ?? false],
      signRequests:             [c?.signRequests ?? true],
      allowUnsolicitedResponse: [c?.allowUnsolicitedResponse ?? false],
    });
  }

  get isEdit(): boolean { return !!this.data.config; }

  get f() { return this.form.controls; }

  save(): void {
    if (this.form.invalid || this.saving) return;
    this.saving = true;
    const v = this.form.value;
    const payload: UpsertSamlRequest = {
      idpEntityId:        v.idpEntityId.trim(),
      idpSsoUrl:          v.idpSsoUrl.trim(),
      idpX509Certificate: v.idpX509Certificate.trim(),
      attributeMapping: {
        email:     v.attrEmail.trim(),
        firstName: v.attrFirstName.trim(),
        lastName:  v.attrLastName.trim(),
        role:      v.attrRole?.trim() || undefined,
      },
      forceAuthn:   v.forceAuthn,
      signRequests: v.signRequests,
    };

    this.svc.upsertSamlConfig(payload).subscribe({
      next: saved => {
        this.saving = false;
        this.dialogRef.close(saved);
      },
      error: () => {
        this.saving = false;
        this.snackBar.open('Failed to save SAML configuration.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  close(): void { this.dialogRef.close(); }

  copyToClipboard(value: string): void {
    navigator.clipboard.writeText(value).then(() => {
      this.snackBar.open('Copied to clipboard', undefined, { duration: 2000 });
    });
  }
}

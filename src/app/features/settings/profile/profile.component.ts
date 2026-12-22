import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators, AbstractControl } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { SettingsService } from '../services/settings.service';
import { UserProfile, ActiveSession } from '../settings.models';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, FormsModule,
    MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
  ],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss'],
})
export class ProfileComponent implements OnInit {
  profile: UserProfile | null = null;
  loadingProfile = true;

  profileForm!: FormGroup;
  passwordForm!: FormGroup;

  savingProfile = false;
  savingPassword = false;

  showCurrent = false;
  showNew = false;
  showConfirm = false;

  activeSessions: ActiveSession[] = [];
  loadingSessions = false;
  revokingJti: string | null = null;
  revokingOthers = false;

  constructor(
    private fb: FormBuilder,
    private settingsService: SettingsService,
    private authService: AuthService,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.buildForms();
    this.loadProfile();
    this.loadSessions();
  }

  private buildForms(): void {
    this.profileForm = this.fb.group({
      firstName: ['', [Validators.required]],
      lastName: [''],
      email: [{ value: '', disabled: true }],
      displayName: ['', [Validators.required, Validators.maxLength(60)]],
    });

    const syncDisplayName = () => {
      const first = (this.profileForm.get('firstName')?.value || '').trim();
      const last = (this.profileForm.get('lastName')?.value || '').trim();
      const full = (first + ' ' + last).trim();
      this.profileForm.get('displayName')?.setValue(full, { emitEvent: false });
    };

    this.profileForm.get('firstName')?.valueChanges.subscribe(() => syncDisplayName());
    this.profileForm.get('lastName')?.valueChanges.subscribe(() => syncDisplayName());

    this.passwordForm = this.fb.group(
      {
        currentPassword: ['', [Validators.required]],
        newPassword: ['', [Validators.required, Validators.minLength(8)]],
        confirmPassword: ['', [Validators.required]],
      },
      { validators: this.passwordMatchValidator }
    );
  }

  private passwordMatchValidator(g: AbstractControl) {
    const n = g.get('newPassword')?.value;
    const c = g.get('confirmPassword')?.value;
    return n && c && n !== c ? { mismatch: true } : null;
  }

  private loadProfile(): void {
    this.loadingProfile = true;
    this.settingsService.getProfile().subscribe({
      next: (p) => {
        this.profile = p;
        const nameParts = (p.name || '').trim().split(/\s+/);
        const firstName = nameParts[0] || '';
        const lastName = nameParts.slice(1).join(' ') || '';

        this.profileForm.patchValue({
          firstName: firstName,
          lastName: lastName,
          email: p.email,
          displayName: p.name,
        }, { emitEvent: false });

        this.loadingProfile = false;
      },
      error: () => {
        this.loadingProfile = false;
        this.snackBar.open('Failed to load profile.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  loadSessions(): void {
    this.loadingSessions = true;
    this.settingsService.getSessions().subscribe({
      next: (sessions) => {
        this.activeSessions = sessions || [];
        this.loadingSessions = false;
      },
      error: () => {
        this.loadingSessions = false;
      }
    });
  }

  revokeSession(jti: string): void {
    if (this.revokingJti) return;
    this.revokingJti = jti;
    this.settingsService.revokeSession(jti).subscribe({
      next: () => {
        this.revokingJti = null;
        this.snackBar.open('Session revoked', undefined, { duration: 3000 });
        this.loadSessions();
      },
      error: () => {
        this.revokingJti = null;
        this.snackBar.open('Failed to revoke session', 'Dismiss', { duration: 4000 });
      }
    });
  }

  revokeOtherSessions(): void {
    if (this.revokingOthers) return;
    this.revokingOthers = true;
    this.settingsService.revokeAllOtherSessions().subscribe({
      next: () => {
        this.revokingOthers = false;
        this.snackBar.open('All other active sessions revoked', undefined, { duration: 3000 });
        this.loadSessions();
      },
      error: () => {
        this.revokingOthers = false;
        this.snackBar.open('Failed to revoke sessions', 'Dismiss', { duration: 4000 });
      }
    });
  }

  get initials(): string {
    if (!this.profile) return '?';
    return this.profile?.name[0]?.toUpperCase() || `${this.profile?.firstName?.[0] ?? ''}${this.profile?.lastName?.[0] ?? ''}`?.toUpperCase();
  }

  saveProfile(): void {
    if (this.profileForm.invalid || this.savingProfile) return;
    this.savingProfile = true;
    const v = this.profileForm.value;
    const first = (v.firstName || '').trim();
    const last = (v.lastName || '').trim();
    const displayName = (v.displayName || '').trim() || `${first} ${last}`.trim();

    this.settingsService.updateProfile({
      firstName: first,
      lastName: last,
      displayName: displayName,
    }).subscribe({
      next: (updated: any) => {
        this.profile = updated;
        if (updated && updated.name) {
          const nameParts = (updated.name || '').trim().split(/\s+/);
          this.profileForm.patchValue({
            firstName: nameParts[0] || '',
            lastName: nameParts.slice(1).join(' ') || '',
            displayName: updated.name,
          }, { emitEvent: false });

          const current = this.authService.currentUser;
          if (current) {
            this.authService.setUser({ ...current, name: updated.name });
          }
        }
        this.savingProfile = false;
        this.snackBar.open('Profile updated successfully', undefined, { duration: 3000 });
      },
      error: () => {
        this.savingProfile = false;
        this.snackBar.open('Failed to update profile.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  savePassword(): void {
    if (this.passwordForm.invalid || this.savingPassword) return;
    this.savingPassword = true;
    const v = this.passwordForm.value;
    this.settingsService.changePassword({
      currentPassword: v.currentPassword,
      newPassword: v.newPassword,
    }).subscribe({
      next: () => {
        this.savingPassword = false;
        this.passwordForm.reset();
        this.snackBar.open('Password updated successfully', undefined, { duration: 3000 });
      },
      error: (err) => {
        this.savingPassword = false;
        const msg = err.status === 400 ? 'Current password is incorrect.' : 'Failed to update password.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  get f() { return this.profileForm.controls; }
  get p() { return this.passwordForm.controls; }
}

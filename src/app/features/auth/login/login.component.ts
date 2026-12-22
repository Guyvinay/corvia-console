import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, AbstractControl, AsyncValidatorFn } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Observable, of, timer } from 'rxjs';
import { switchMap, map, catchError } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { AuthResponse } from '../../../core/models/auth.models';
import { SettingsService } from '../../settings/services/settings.service';
import { FirebaseMessagingService } from '../../../core/services/firebase-messaging.service';
import { DeviceTokenService } from '../../../core/services/device-token.service';
import { NotificationService } from '../../../core/services/notification.service';

export type LoginMode = 'login' | 'register' | 'tenant' | 'forgot' | 'reset';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatIconModule, MatProgressSpinnerModule, MatSnackBarModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
})
export class LoginComponent implements OnInit {
  mode: LoginMode = 'login';
  showPass = false;
  showResetPass = false;
  showResetConfirmPass = false;
  returnUrl = '/home';

  // ── Forms ─────────────────────────────────────────────────────────────────
  form!: FormGroup;
  registerForm!: FormGroup;
  tenantForm!: FormGroup;
  forgotForm!: FormGroup;
  resetForm!: FormGroup;

  // ── Loading states ────────────────────────────────────────────────────────
  loading          = false;
  creatingUser     = false;
  requestingTenant = false;
  requestingReset  = false;
  resettingPassword = false;
  loadingProvider: 'google' | 'github' | null = null;

  readonly features = [
    { icon: 'smart_toy',      title: 'AI Agents & MCP',  desc: 'Plug autonomous agents into enterprise microservices' },
    { icon: 'hub',            title: 'Dynamic Tool Hub', desc: 'Discover and invoke MCP tools in real-time' },
    { icon: 'search',         title: 'Hybrid RAG',       desc: 'Search knowledge bases with grounded citations' },
    { icon: 'corporate_fare', title: 'Multi-tenant',     desc: 'Full data isolation and RBAC per organisation' },
  ];

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private snackBar: MatSnackBar,
    private settingsService: SettingsService,
    private firebaseMessagingService: FirebaseMessagingService,
    private notificationService: NotificationService,
  ) {
      this.firebaseMessagingService.listen();
  }

  ngOnInit(): void {
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] ?? '/home';

    this.form = this.fb.group({
      email:    ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
    });

    this.registerForm = this.fb.group({
      name:     ['', [Validators.required, Validators.minLength(3)]],
      email:    ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
    });

    this.tenantForm = this.fb.group({
      organizationName: ['', [Validators.required, Validators.maxLength(80)]],
      contactName:      ['', Validators.required],
      contactEmail:     ['', [Validators.required, Validators.email]],
      contactPhone:     [''],
      description:      [''],
    });



    this.forgotForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
    });

    this.resetForm = this.fb.group(
      {
        email: ['', [Validators.required, Validators.email]],
        token: ['', [Validators.required]],
        newPassword: ['', [Validators.required, Validators.minLength(6)]],
        confirmPassword: ['', [Validators.required]],
      },
      { validators: this.passwordMatchValidator }
    );

    const qp = this.route.snapshot.queryParams;
    if (qp['mode'] === 'reset' || qp['token']) {
      this.mode = 'reset';
      if (qp['email']) this.resetForm.patchValue({ email: qp['email'] });
      if (qp['token']) this.resetForm.patchValue({ token: qp['token'] });
    }
  }

  private passwordMatchValidator(g: AbstractControl) {
    const n = g.get('newPassword')?.value;
    const c = g.get('confirmPassword')?.value;
    return n && c && n !== c ? { mismatch: true } : null;
  }

  // ── Login ─────────────────────────────────────────────────────────────────
  login(): void {
    if (this.form.invalid || this.loading) return;
    this.loading = true;
    this.authService.login(this.form.value).subscribe({
      next: (_: AuthResponse) => {
        this.loading = false;

        this.router.navigateByUrl(this.returnUrl);

        // Async background FCM registration (non-blocking)
        this.firebaseMessagingService.requestPermission().then(token => {
          if (token) {
            this.notificationService.register(token).subscribe({
              error: (err) => console.warn('Failed to register device token:', err)
            });
          }
        }).catch(err => {
          console.warn('Firebase messaging permission error:', err);
        });
      },
      error: (err) => {
        this.loading = false;
        const msg = err.status === 401 ? 'Invalid email or password.' : 'Login failed. Please try again.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  // ── Register ──────────────────────────────────────────────────────────────
  register(): void {
    if (this.registerForm.invalid || this.creatingUser) return;
    this.creatingUser = true;
    const v = this.registerForm.value;
    this.settingsService.createPublicUser({
      email: v.email.trim().toLowerCase(),
      password: v.password,
      name: v.name.trim(),
      isActive: true,
      tenantId: 'public',
      roles: [],
    }).subscribe({
      next: () => {
        this.creatingUser = false;
        this.snackBar.open('Account created! Please sign in.', undefined, { duration: 3000 });
        this.registerForm.reset();
        this.mode = 'login';
      },
      error: (err) => {
        this.creatingUser = false;
        const msg = err.status === 409 ? 'User already exists.' : err.status === 400 ? 'Invalid input.' : 'Failed to create account.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  // ── Request tenant ────────────────────────────────────────────────────────
  requestTenant(): void {
    if (this.tenantForm.invalid || this.requestingTenant) return;
    this.requestingTenant = true;
    const v = this.tenantForm.value;
    const orgName = v.organizationName.trim();
    const generatedSlug = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    this.settingsService.requestTenant({
      organizationName: orgName,
      slug:             generatedSlug,
      contactName:      v.contactName.trim(),
      contactEmail:     v.contactEmail.trim().toLowerCase(),
      contactPhone:     v.contactPhone?.trim() || undefined,
      description:      v.description?.trim() || undefined,
    })
    .subscribe({
      next: () => {
        this.requestingTenant = false;
        this.snackBar.open('Tenant request submitted! We\'ll review and set you up soon.', undefined, { duration: 6000 });
        this.tenantForm.reset();
        this.mode = 'login';
      },
      error: (err: any) => {
        this.requestingTenant = false;
        const msg = err.status === 409 ? 'That slug is already taken.' : 'Request failed. Please try again.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  resendCooldown    = 0;
  private resendTimer: any = null;

  startResendTimer(seconds: number = 60): void {
    this.resendCooldown = seconds;
    if (this.resendTimer) clearInterval(this.resendTimer);
    this.resendTimer = setInterval(() => {
      this.resendCooldown--;
      if (this.resendCooldown <= 0) {
        clearInterval(this.resendTimer);
        this.resendTimer = null;
      }
    }, 1000);
  }

  // ── Forgot / Reset Password ────────────────────────────────────────────────
  requestPasswordReset(): void {
    if (this.forgotForm.invalid || this.requestingReset || this.resendCooldown > 0) return;
    this.requestingReset = true;
    const email = this.forgotForm.value.email.trim().toLowerCase();
    this.authService.requestPasswordReset(email).subscribe({
      next: (res) => {
        this.requestingReset = false;
        const msg = res?.data || res?.message || 'Password reset request submitted. Check your email for details.';
        this.snackBar.open(msg, 'OK', { duration: 6000 });
        this.resetForm.patchValue({ email });
        this.mode = 'reset';
        this.startResendTimer(60);
      },
      error: (err) => {
        this.requestingReset = false;
        const msg = err?.error?.errorMsg || err?.error?.message || 'Failed to send password reset request.';
        this.snackBar.open(msg, 'Dismiss', { duration: 6000 });
      },
    });
  }

  resendResetCode(): void {
    if (this.resendCooldown > 0 || this.requestingReset) return;
    const email = (this.resetForm.value.email || this.forgotForm.value.email || '').trim().toLowerCase();
    if (!email) {
      this.snackBar.open('Please enter your email address.', 'Dismiss', { duration: 4000 });
      return;
    }
    this.requestingReset = true;
    this.authService.requestPasswordReset(email).subscribe({
      next: (res) => {
        this.requestingReset = false;
        const msg = res?.data || res?.message || 'A new password reset code has been sent to your email.';
        this.snackBar.open(msg, 'OK', { duration: 6000 });
        this.startResendTimer(60);
      },
      error: (err) => {
        this.requestingReset = false;
        const msg = err?.error?.errorMsg || err?.error?.message || 'Failed to send password reset request.';
        this.snackBar.open(msg, 'Dismiss', { duration: 6000 });
      },
    });
  }

  submitResetPassword(): void {
    if (this.resetForm.invalid || this.resettingPassword) return;
    this.resettingPassword = true;
    const v = this.resetForm.value;
    const email = v.email.trim().toLowerCase();
    const token = v.token.trim();
    const newPassword = v.newPassword;

    this.authService.resetPassword({ email, token, newPassword }).subscribe({
      next: (res) => {
        this.resettingPassword = false;
        const msg = res?.data || res?.message || 'Password reset successfully! Please sign in with your new password.';
        this.snackBar.open(msg, 'OK', { duration: 5000 });
        this.form.patchValue({ email });
        this.mode = 'login';
      },
      error: (err) => {
        this.resettingPassword = false;
        const msg = err?.error?.errorMsg || err?.error?.message || 'Failed to reset password. Please verify your token and make sure you clicked the activation link in your email.';
        this.snackBar.open(msg, 'Dismiss', { duration: 6000 });
      },
    });
  }

  // ── OAuth ─────────────────────────────────────────────────────────────────
  loginWithGoogle(): void { this.loading = true; this.authService.initiateOAuth('google'); }
  loginWithGithub(): void { this.loading = true; this.authService.initiateOAuth('github'); }

  setMode(m: LoginMode): void { this.mode = m; }

  // ── Accessors ─────────────────────────────────────────────────────────────
  get f()  { return this.form.controls; }
  get r()  { return this.registerForm.controls; }
  get t()  { return this.tenantForm.controls; }
  get fg() { return this.forgotForm.controls; }
  get rs() { return this.resetForm.controls; }
}
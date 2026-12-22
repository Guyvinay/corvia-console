import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-oauth-callback',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './oauth-callback.component.html',
  styleUrls: ['./oauth-callback.component.scss']
})
export class OAuthCallbackComponent implements OnInit {
  error: string | null = null;
  private handled = false;

  steps = [
    'Connecting to provider...',
    'Verifying your account...',
    'Preparing your workspace...'
  ];

  subSteps = [
    'Securely contacting authentication server.',
    'Validating your identity and permissions.',
    'Loading your data and preferences.'
  ];

  currentStep = 0;
  private interval?: any;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService
  ) {}


  ngOnInit(): void {
    this.startStepAnimation();

    this.route.queryParamMap.subscribe(params => {
      const accessToken = params.get('accessToken');
      const refreshToken = params.get('refreshToken');
      const errParam = params.get('error');

      if (errParam) {
        this.stopStepAnimation();
        this.error = 'The provider denied access. Please try again.';
        return;
      }

      if (!accessToken || !refreshToken) {
        this.stopStepAnimation();
        this.error = 'Invalid authentication response.';
        return;
      }

      this.authService.persistTokens(accessToken, refreshToken);

      this.authService.fetchCurrentUser().subscribe({
        next: (user) => {
          this.stopStepAnimation();
          this.authService.setUser(user);
          this.router.navigate(['/home']);
        },
        error: (err) => {
          this.stopStepAnimation();
          console.error(err);
          this.error = 'Failed to load user profile.';
        }
      });
    });
  }

  private startStepAnimation(): void {
    this.interval = setInterval(() => {
      if (this.currentStep < this.steps.length - 1) {
        this.currentStep++;
      }
    }, 1200);
  }

  private stopStepAnimation(): void {
    if (this.interval) {
      clearInterval(this.interval);
    }
  }
  goToLogin(): void {
    this.router.navigate(['/auth/login']);
  }
}
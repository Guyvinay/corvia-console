import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EmailSenderService } from '../services/email-sender.service';
import { Campaign } from '../email-sender.models';

@Component({
  selector: 'app-email-analytics',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './email-analytics.component.html',
  styleUrls: ['./email-analytics.component.scss'],
})
export class EmailAnalyticsComponent implements OnInit {
  loading = true;
  selectedDuration = '7d';
  selectedCampaignId = '';

  campaigns: Campaign[] = [];
  summaryData: any = null;

  constructor(
    private svc: EmailSenderService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.loadCampaigns();
    this.loadAnalytics();
  }

  loadCampaigns(): void {
    this.svc.getCampaigns().subscribe({
      next: (res) => {
        this.campaigns = res?.data?.content || [];
      },
      error: (err) => console.error('Failed to load campaigns:', err),
    });
  }

  loadAnalytics(): void {
    this.loading = true;
    this.svc.getAnalyticsSummary(this.selectedDuration, this.selectedCampaignId).subscribe({
      next: (res) => {
        this.loading = false;
        this.summaryData = res?.data || null;
      },
      error: (err) => {
        this.loading = false;
        console.error('Failed to load analytics:', err);
      },
    });
  }

  onFilterChange(): void {
    this.loadAnalytics();
  }

  goBack(): void {
    this.router.navigate(['/email']);
  }

  getMaxBarValue(): number {
    if (!this.summaryData?.dailyTrends || this.summaryData.dailyTrends.length === 0) return 1;
    return Math.max(...this.summaryData.dailyTrends.map((t: any) => Math.max(t.sentCount, t.openCount, 1)));
  }
}

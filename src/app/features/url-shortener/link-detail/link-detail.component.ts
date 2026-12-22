import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { forkJoin } from 'rxjs';

import { UrlShortenerService } from '../services/url-shortener.service';
import { ShortenedUrl, LinkAnalytics } from '../url-shortener.models';
import { CreateLinkDialogComponent } from '../create-link-dialog/create-link-dialog.component';

@Component({
  selector: 'app-link-detail',
  standalone: true,
  imports: [
    CommonModule, MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule, MatDialogModule,
  ],
  templateUrl: './link-detail.component.html',
  styleUrls: ['./link-detail.component.scss'],
})
export class LinkDetailComponent implements OnInit {
  link:      ShortenedUrl | null  = null;
  analytics: LinkAnalytics | null = null;
  loading    = true;
  error: string | null            = null;
  selectedDays                    = 30;

  readonly dayOptions = [7, 14, 30, 90];

  constructor(
    private route:    ActivatedRoute,
    private router:   Router,
    private svc:      UrlShortenerService,
    private snackBar: MatSnackBar,
    private dialog:   MatDialog,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id')!;
    this.load(id);
  }

  load(id: string): void {
    this.loading = true;
    forkJoin({
      link:      this.svc.getLink(id),
      analytics: this.svc.getLinkAnalytics(id, this.selectedDays),
    }).subscribe({
      next: ({ link, analytics }) => {
        this.link      = link;
        this.analytics = analytics;
        this.loading   = false;
      },
      error: () => { this.error = 'Failed to load link analytics.'; this.loading = false; },
    });
  }

  changeDays(days: number): void {
    this.selectedDays = days;
    if (this.link) this.load(this.link.id);
  }

  copyShortUrl(): void {
    if (!this.link) return;
    navigator.clipboard.writeText(this.link.shortUrl).then(() => {
      this.snackBar.open('Copied!', undefined, { duration: 2000 });
    });
  }

  goBack(): void { this.router.navigate(['/links']); }

  statusClass(status: string): string {
    return { ACTIVE: 'badge--active', PAUSED: 'badge--paused', EXPIRED: 'badge--expired' }[status] ?? '';
  }

  // Build a simple bar chart from clicksOverTime data using CSS widths
  get maxClicks(): number {
    if (!this.analytics?.clicksOverTime.length) return 1;
    return Math.max(...this.analytics.clicksOverTime.map(d => d.clicks), 1);
  }

  barWidth(clicks: number): string {
    return `${Math.round((clicks / this.maxClicks) * 100)}%`;
  }

  get recentDays() {
    return this.analytics?.clicksOverTime.slice(-14) ?? [];
  }

  openEdit(): void {
    if (!this.link) return;
    const ref = this.dialog.open(CreateLinkDialogComponent, {
      width: '520px',
      panelClass: 'ff-dialog',
      data: { link: this.link },
    });
    ref.afterClosed().subscribe((result: ShortenedUrl | undefined) => {
      if (result) {
        this.load(this.link!.id);
      }
    });
  }

  toggleStatus(): void {
    if (!this.link) return;
    const req$ = this.link.status === 'ACTIVE'
      ? this.svc.pauseLink(this.link.id)
      : this.svc.resumeLink(this.link.id);

    req$.subscribe({
      next: updated => {
        this.link = updated;
        this.snackBar.open(
          updated.status === 'ACTIVE' ? 'Link resumed' : 'Link paused',
          undefined, { duration: 2500 }
        );
      },
      error: () => this.snackBar.open('Failed to update link status.', 'Dismiss', { duration: 3000 }),
    });
  }

  get uniqueClickRate(): number {
    if (!this.analytics || this.analytics.totalClicks === 0) return 0;
    return Math.round((this.analytics.uniqueClicks / this.analytics.totalClicks) * 100);
  }

  get peakClickDay(): { date: string; clicks: number } | null {
    if (!this.analytics?.clicksOverTime.length) return null;
    const sorted = [...this.analytics.clicksOverTime].sort((a, b) => b.clicks - a.clicks);
    return sorted[0].clicks > 0 ? sorted[0] : null;
  }

  get maxClickPercent(): number {
    if (!this.link?.maxClicks || this.link.maxClicks === 0) return 0;
    return Math.min(100, Math.round((this.link.totalClicks / this.link.maxClicks) * 100));
  }

  get parsedGeoRules(): { [country: string]: string } | null {
    if (!this.link?.geoRulesJson) return null;
    try {
      return JSON.parse(this.link.geoRulesJson);
    } catch (e) {
      return null;
    }
  }

  get utmParams(): { [key: string]: string } {
    if (!this.link?.originalUrl) return {};
    try {
      const url = new URL(this.link.originalUrl);
      const res: { [key: string]: string } = {};
      url.searchParams.forEach((val, key) => {
        if (key.startsWith('utm_')) {
          res[key] = val;
        }
      });
      return res;
    } catch (e) {
      return {};
    }
  }

  get qrCodeUrl(): string {
    return this.link ? this.svc.getQrCodeUrl(this.link.id, 200) : '';
  }
}

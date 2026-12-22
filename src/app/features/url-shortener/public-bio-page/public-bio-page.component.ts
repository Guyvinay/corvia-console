import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatIconModule } from '@angular/material/icon';
import { BioPageService } from '../services/bio-page.service';
import { BioLinkItem, BioPage } from '../bio-page.models';

@Component({
  selector: 'app-public-bio-page',
  standalone: true,
  imports: [CommonModule, MatProgressSpinnerModule, MatIconModule],
  templateUrl: './public-bio-page.component.html',
  styleUrls: ['./public-bio-page.component.scss'],
})
export class PublicBioPageComponent implements OnInit {
  slug = '';
  bioPage: BioPage | null = null;
  loading = true;
  error: string | null = null;
  links: BioLinkItem[] = [];
  socialLinks: { [key: string]: string } = {};
  skills: string[] = [];

  constructor(
    private route: ActivatedRoute,
    private bioSvc: BioPageService,
  ) {}

  ngOnInit(): void {
    this.slug = this.route.snapshot.paramMap.get('slug') ?? '';
    if (this.slug) {
      this.loadBioPage();
    } else {
      this.error = 'Bio page not found.';
      this.loading = false;
    }
  }

  loadBioPage(): void {
    this.loading = true;
    this.error = null;
    this.bioSvc.getPublicBioPage(this.slug).subscribe({
      next: (data) => {
        this.bioPage = data;
        this.parseData(data);
        this.loading = false;
      },
      error: () => {
        this.error = 'Bio page not found or unavailable.';
        this.loading = false;
      },
    });
  }

  private parseData(data: BioPage): void {
    if (data.linksJson) {
      try {
        this.links = JSON.parse(data.linksJson);
      } catch (e) {
        this.links = [];
      }
    }
    if (data.socialLinksJson) {
      try {
        this.socialLinks = JSON.parse(data.socialLinksJson);
      } catch (e) {
        this.socialLinks = {};
      }
    }
    if (data.skillsJson) {
      try {
        this.skills = JSON.parse(data.skillsJson);
      } catch (e) {
        this.skills = [];
      }
    }
  }

  getThemeBg(): string {
    const t = this.bioPage?.theme;
    if (t === 'DARK') return 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)';
    if (t === 'OCEAN') return 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)';
    if (t === 'MINIMAL') return '#f8fafc';
    return 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
  }
}

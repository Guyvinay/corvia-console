import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDividerModule } from '@angular/material/divider';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';

import { UrlShortenerService } from '../services/url-shortener.service';
import { ShortenedUrl, LinkStatus, LinkStats } from '../url-shortener.models';
import { CreateLinkDialogComponent } from '../create-link-dialog/create-link-dialog.component';
import { BioPageDialogComponent } from '../bio-page-dialog/bio-page-dialog.component';
import { BioPageService } from '../services/bio-page.service';
import { BioPage } from '../bio-page.models';

@Component({
  selector: 'app-links-list',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule,
    MatIconModule, MatButtonModule, MatMenuModule,
    MatTooltipModule, MatProgressSpinnerModule,
    MatSnackBarModule, MatDividerModule, MatDialogModule,
  ],
  templateUrl: './links-list.component.html',
  styleUrls: ['./links-list.component.scss'],
})
export class LinksListComponent implements OnInit, OnDestroy {
  activeTab: 'links' | 'bioPages' = 'links';
  links: ShortenedUrl[]     = [];
  bioPages: BioPage[]       = [];
  stats: LinkStats | null   = null;
  loading                   = true;
  loadingBio                = false;
  error: string | null      = null;

  activeFilter: LinkStatus | 'ALL' = 'ALL';
  searchControl = new FormControl('');

  // Pagination
  page          = 0;
  pageSize      = 20;
  totalElements = 0;
  totalPages    = 0;

  private destroy$ = new Subject<void>();

  readonly filters: { key: LinkStatus | 'ALL'; label: string }[] = [
    { key: 'ALL',     label: 'All'     },
    { key: 'ACTIVE',  label: 'Active'  },
    { key: 'PAUSED',  label: 'Paused'  },
    { key: 'EXPIRED', label: 'Expired' },
  ];

  constructor(
    private svc: UrlShortenerService,
    private bioSvc: BioPageService,
    private router: Router,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.loadStats();
    this.loadLinks();
    this.loadBioPages();

    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => { this.page = 0; this.loadLinks(); });
  }

  switchTab(tab: 'links' | 'bioPages'): void {
    this.activeTab = tab;
    if (tab === 'bioPages' && this.bioPages.length === 0) {
      this.loadBioPages();
    }
  }

  loadBioPages(): void {
    this.loadingBio = true;
    this.bioSvc.getBioPages(0, 50).subscribe({
      next: (res) => {
        this.bioPages = res.content;
        this.loadingBio = false;
      },
      error: () => {
        this.loadingBio = false;
      },
    });
  }

  copyBioUrl(page: BioPage, event: MouseEvent): void {
    event.stopPropagation();
    navigator.clipboard.writeText(page.bioUrl).then(() => {
      this.snackBar.open('Bio Page URL copied to clipboard!', undefined, { duration: 2500 });
    });
  }

  openEditBioPage(bioPage: BioPage, event?: MouseEvent): void {
    if (event) event.stopPropagation();
    const ref = this.dialog.open(BioPageDialogComponent, {
      width: '880px',
      maxWidth: '95vw',
      panelClass: 'ff-bio-dialog',
      data: { bioPage },
    });
    ref.afterClosed().subscribe((res) => {
      if (res) this.loadBioPages();
    });
  }

  deleteBioPage(bioPage: BioPage, event: MouseEvent): void {
    event.stopPropagation();
    if (confirm(`Are you sure you want to delete Bio Page '${bioPage.profileName}'?`)) {
      this.bioSvc.deleteBioPage(bioPage.id).subscribe({
        next: () => {
          this.snackBar.open('Bio page deleted', undefined, { duration: 2500 });
          this.loadBioPages();
        },
        error: () => this.snackBar.open('Failed to delete Bio page', 'Dismiss', { duration: 3000 }),
      });
    }
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  private loadStats(): void {
    this.svc.getStats().subscribe({ next: s => this.stats = s });
  }

  loadLinks(): void {
    this.loading = true;
    this.error   = null;
    this.svc.getLinks({
      status: this.activeFilter === 'ALL' ? undefined : this.activeFilter,
      search: this.searchControl.value ?? '',
      page:   this.page,
      size:   this.pageSize,
    }).subscribe({
      next: res => {
        this.links         = res.content;
        this.totalElements = res.totalElements;
        this.totalPages    = res.totalPages;
        this.loading       = false;
      },
      error: () => { this.error = 'Failed to load links.'; this.loading = false; },
    });
  }

  setFilter(f: LinkStatus | 'ALL'): void {
    this.activeFilter = f;
    this.page = 0;
    this.loadLinks();
  }

  openCreate(link?: ShortenedUrl): void {
    const ref = this.dialog.open(CreateLinkDialogComponent, {
      width: '520px',
      panelClass: 'ff-dialog',
      data: { link },
    });
    ref.afterClosed().subscribe((result: ShortenedUrl | undefined) => {
      if (result) {
        this.loadLinks();
        this.loadStats();
      }
    });
  }

  openCreateBioPage(): void {
    const ref = this.dialog.open(BioPageDialogComponent, {
      width: '880px',
      maxWidth: '95vw',
      panelClass: 'ff-bio-dialog',
      data: {},
    });
    ref.afterClosed().subscribe((res) => {
      if (res) this.loadBioPages();
    });
  }

  openDetail(link: ShortenedUrl): void {
    this.router.navigate(['/links', link.id]);
  }

  copyShortUrl(link: ShortenedUrl, event: MouseEvent): void {
    event.stopPropagation();
    navigator.clipboard.writeText(link.shortUrl).then(() => {
      this.snackBar.open('Copied!', undefined, { duration: 2000 });
    });
  }

  toggleStatus(link: ShortenedUrl, event: MouseEvent): void {
    event.stopPropagation();
    const req$ = link.status === 'ACTIVE'
      ? this.svc.pauseLink(link.id)
      : this.svc.resumeLink(link.id);

    req$.subscribe({
      next: updated => {
        this.links = this.links.map(l => l.id === updated.id ? updated : l);
        this.snackBar.open(
          updated.status === 'ACTIVE' ? 'Link resumed' : 'Link paused',
          undefined, { duration: 2500 }
        );
      },
      error: () => this.snackBar.open('Failed to update link.', 'Dismiss', { duration: 4000 }),
    });
  }

  deleteLink(link: ShortenedUrl, event: MouseEvent): void {
    event.stopPropagation();
    this.svc.deleteLink(link.id).subscribe({
      next: () => {
        this.links = this.links.filter(l => l.id !== link.id);
        this.totalElements--;
        this.loadStats();
        this.snackBar.open('Link deleted', undefined, { duration: 3000 });
      },
      error: () => this.snackBar.open('Failed to delete.', 'Dismiss', { duration: 4000 }),
    });
  }

  prevPage(): void { if (this.page > 0) { this.page--; this.loadLinks(); } }
  nextPage(): void { if (this.page < this.totalPages - 1) { this.page++; this.loadLinks(); } }

  get startRow(): number { return this.page * this.pageSize + 1; }
  get endRow():   number { return Math.min((this.page + 1) * this.pageSize, this.totalElements); }

  exportCsv(): void {
    this.svc.exportLinksCsv({
      status: this.activeFilter === 'ALL' ? undefined : this.activeFilter,
      search: this.searchControl.value ?? '',
    }).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'short-links-export.csv';
        a.click();
        window.URL.revokeObjectURL(url);
        this.snackBar.open('Links exported to CSV!', undefined, { duration: 2500 });
      },
      error: () => this.snackBar.open('Failed to export CSV.', 'Dismiss', { duration: 3000 }),
    });
  }

  getQrCodeUrl(link: ShortenedUrl): string {
    return this.svc.getQrCodeUrl(link.id, 250);
  }

  statusClass(status: LinkStatus): string {
    return { ACTIVE: 'badge--active', PAUSED: 'badge--paused', EXPIRED: 'badge--expired' }[status];
  }

  trackById(_: number, l: ShortenedUrl): string { return l.id; }
}

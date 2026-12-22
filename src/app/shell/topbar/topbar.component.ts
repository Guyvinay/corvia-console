import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, NavigationEnd, ActivatedRoute, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';
import { NotificationBellComponent } from '../../features/notification/notification-bell.component';

export interface Breadcrumb { label: string; route?: string; }

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, NotificationBellComponent],
  templateUrl: './topbar.component.html',
  styleUrls: ['./topbar.component.scss'],
})
export class TopbarComponent implements OnInit, OnDestroy {
  breadcrumbs: Breadcrumb[] = [];
  private destroy$ = new Subject<void>();

  constructor(private router: Router, private activatedRoute: ActivatedRoute) {}

  ngOnInit(): void {
    this.breadcrumbs = this.buildBreadcrumbs(this.activatedRoute.root);
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntil(this.destroy$))
      .subscribe(() => { this.breadcrumbs = this.buildBreadcrumbs(this.activatedRoute.root); });
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  private buildBreadcrumbs(route: ActivatedRoute, url = '', crumbs: Breadcrumb[] = []): Breadcrumb[] {
    for (const child of route.children) {
      const segment = child.snapshot.url.map((s) => s.path).join('/');
      if (segment) url += `/${segment}`;
      const label = child.snapshot.data['breadcrumb'];
      if (label) crumbs.push({ label, route: url });
      this.buildBreadcrumbs(child, url, crumbs);
    }
    return crumbs;
  }

  navigate(route?: string): void { if (route) this.router.navigateByUrl(route); }
}

import { Routes } from '@angular/router';

export const urlShortenerRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./links-list/links-list.component').then(m => m.LinksListComponent),
    data: { breadcrumb: 'Links' },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./link-detail/link-detail.component').then(m => m.LinkDetailComponent),
    data: { breadcrumb: 'Links' },
  },
];

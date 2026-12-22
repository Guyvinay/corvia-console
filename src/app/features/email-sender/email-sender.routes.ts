import { Routes } from '@angular/router';

export const emailSenderRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./dashboard/email-dashboard.component').then(m => m.EmailDashboardComponent),
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./new-campaign/new-campaign.component').then(m => m.NewCampaignComponent),
  },
  {
    path: 'campaigns/:id',
    loadComponent: () =>
      import('./campaign-report/campaign-report.component').then(m => m.CampaignReportComponent),
  },
  {
    path: 'templates',
    loadComponent: () =>
      import('./templates/templates.component').then(m => m.TemplatesComponent),
  },
  {
    path: 'logs',
    loadComponent: () =>
      import('./email-logs/email-logs.component').then(m => m.EmailLogsComponent),
  },
  {
    path: 'analytics',
    loadComponent: () =>
      import('./analytics/email-analytics.component').then(m => m.EmailAnalyticsComponent),
  },
];

import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { ShellComponent } from './shell/shell.component';

export const routes: Routes = [
  // { path: '', redirectTo: 'auth', pathMatch: 'full' },
  // Default: authenticated users → home dashboard
  { path: '', redirectTo: 'home', pathMatch: 'full' },

  {
    path: 'bio/:slug',
    loadComponent: () =>
      import('./features/url-shortener/public-bio-page/public-bio-page.component')
        .then(m => m.PublicBioPageComponent),
  },
  {
    path: 'embed/:slug',
    loadComponent: () =>
      import('./features/embed/embed-chat.component')
        .then(m => m.EmbedChatComponent),
  },
  {
    path: 'auth/callback',
    loadComponent: () =>
      import('./features/auth/ouauth-callback/oauth-callback.component')
        .then(m => m.OAuthCallbackComponent),
  },
  {
    path: 'auth',
    canActivate: [guestGuard],
    loadChildren: () =>
      import('./features/auth/auth.routes').then(m => m.authRoutes),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      // ── Home dashboard (default landing) ──────────────────────────────────
      {
        path: 'home',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes')
            .then(m => m.dashboardRoutes),
      },
      {
        path: 'settings',
        loadChildren: () =>
          import('./features/settings/settings.routes').then(m => m.settingsRoutes),
      },
      {
        path: 'messages',
        loadChildren: () =>
          import('./features/chat/chat.routes').then(m => m.chatRoutes),
      },
      {
        path: 'links',
        loadChildren: () =>
          import('./features/url-shortener/url-shortener.routes')
            .then(m => m.urlShortenerRoutes),
      },
      {
        path: 'email',
        loadChildren: () =>
          import('./features/email-sender/email-sender.routes')
            .then(m => m.emailSenderRoutes),
      },
      // ── Content / Blogging ───────────────────────────────────────────────
      {
        path: 'notifications',
        loadChildren: () =>
          import('./features/notification-center/notification-center.routes')
            .then(m => m.notificationCenterRoutes),
      },
      {
        path: 'ai',
        loadChildren: () =>
          import('./features/ai/ai.routes').then(m => m.aiRoutes),
      },
      {
        path: 'agents',
        redirectTo: 'settings/agents',
        pathMatch: 'full',
      },
    ],
  },

  // { path: '**', redirectTo: 'auth' },
  { path: '**', redirectTo: 'home' },
];

import { Routes } from '@angular/router';
import { SettingsShellComponent } from './settings-shell.component';
import { superAdminGuard } from '../../core/guards/super-admin.guard';

export const settingsRoutes: Routes = [
  {
    path: '',
    component: SettingsShellComponent,
    children: [
      { path: '', redirectTo: 'profile', pathMatch: 'full' },
      {
        path: 'profile',
        loadComponent: () =>
          import('./profile/profile.component').then(m => m.ProfileComponent),
      },
      {
        path: 'security',
        loadComponent: () =>
          import('./security/security.component').then(m => m.SecurityComponent),
      },
      {
        path: 'workspace',
        redirectTo: 'profile',
        pathMatch: 'full',
      },
      {
        path: 'members',
        loadComponent: () =>
          import('./members/members.component').then(m => m.MembersComponent),
      },
      {
        path: 'roles',
        loadComponent: () => import('./roles/roles.component').then(m => m.RolesComponent),
      },
      // ── Notifications ──────────────────────────────────────────────────────
      {
        path: 'email-providers',
        loadComponent: () =>
          import('./notifications/email-config/email-config.component')
            .then(m => m.EmailConfigComponent),
      },
      {
        path: 'email-templates',
        loadComponent: () =>
          import('../email-sender/templates/templates.component')
            .then(m => m.TemplatesComponent),
      },
      // ── SUPER_ADMIN only ─────────────────────────────────────────────────
      {
        path: 'tenants',
        canActivate: [superAdminGuard],
        loadComponent: () =>
          import('./tenant-management/tenant-management.component')
            .then(m => m.TenantManagementComponent),
      },
      {
        path: 'tenants/:id',
        canActivate: [superAdminGuard],
        loadComponent: () =>
          import('./tenant-detail/tenant-detail.component')
            .then(m => m.TenantDetailComponent),
      },
      {
        path: 'ai',
        loadComponent: () =>
          import('./ai-settings/ai-settings-shell.component')
            .then(m => m.AiSettingsShellComponent),
        children: [
          { path: '', redirectTo: 'agents', pathMatch: 'full' },
          {
            path: 'agents',
            loadChildren: () =>
              import('../agents/agents.routes').then(m => m.agentsRoutes),
          },
          {
            path: 'knowledge',
            data: { libraryOnly: true },
            loadComponent: () =>
              import('../ai/knowledge/knowledge-workspace/knowledge-workspace.component')
                .then(m => m.KnowledgeWorkspaceComponent),
          },
          {
            path: 'tools',
            loadComponent: () =>
              import('./external-apis/tools-and-apis-shell.component')
                .then(m => m.ToolsAndApisShellComponent),
            children: [
              { path: '', redirectTo: 'apis', pathMatch: 'full' },
              {
                path: 'mcp',
                canActivate: [superAdminGuard],
                loadComponent: () =>
                  import('./mcp-servers/mcp-servers.component')
                    .then(m => m.McpServersComponent),
              },
              {
                path: 'apis',
                loadComponent: () =>
                  import('./external-apis/external-apis.component')
                    .then(m => m.ExternalApisComponent),
              },
            ],
          },
          { path: 'mcp-servers', redirectTo: 'tools/mcp', pathMatch: 'full' },
          {
            path: 'providers',
            loadComponent: () =>
              import('./llm-providers/llm-providers.component')
                .then(m => m.LlmProvidersComponent),
          },
        ],
      },
      // Backward-compatible redirects
      { path: 'agents', redirectTo: 'ai/agents', pathMatch: 'full' },
      { path: 'mcp-servers', redirectTo: 'ai/tools/mcp', pathMatch: 'full' },
      { path: 'knowledge', redirectTo: 'ai/knowledge', pathMatch: 'full' },
      // ── Appearance ───────────────────────────────────────────────────────
      {
        path: 'theme',
        loadComponent: () =>
          import('./theme/theme-settings.component')
            .then(m => m.ThemeSettingsComponent),
      },
    ],
  },
];

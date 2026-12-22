import { Routes } from '@angular/router';
import { AiShellComponent } from './ai-shell/ai-shell.component';

export const aiRoutes: Routes = [
  {
    path: '',
    component: AiShellComponent,
    children: [
      {
        path: '',
        redirectTo: 'chat',
        pathMatch: 'full',
      },
      {
        path: 'chat',
        data: { mode: 'GENERAL_CHAT' },
        loadComponent: () =>
          import('./chat/ai-thread/ai-thread.component')
            .then(m => m.AiThreadComponent),
      },
      {
        path: 'chat/:conversationId',
        data: { mode: 'GENERAL_CHAT' },
        loadComponent: () =>
          import('./chat/ai-thread/ai-thread.component')
            .then(m => m.AiThreadComponent),
      },
      {
        path: 'assistant',
        data: { mode: 'ASSISTANT' },
        loadComponent: () =>
          import('./chat/ai-thread/ai-thread.component')
            .then(m => m.AiThreadComponent),
      },
      {
        path: 'assistant/:conversationId',
        data: { mode: 'ASSISTANT' },
        loadComponent: () =>
          import('./chat/ai-thread/ai-thread.component')
            .then(m => m.AiThreadComponent),
      },
      {
        path: 'knowledge',
        loadComponent: () =>
          import('./knowledge/knowledge-workspace/knowledge-workspace.component')
            .then(m => m.KnowledgeWorkspaceComponent),
      },
      {
        path: 'knowledge/:conversationId',
        loadComponent: () =>
          import('./knowledge/knowledge-workspace/knowledge-workspace.component')
            .then(m => m.KnowledgeWorkspaceComponent),
      },
      {
        path: 'documents',
        redirectTo: 'knowledge',
        pathMatch: 'full',
      },
      {
        path: 'search',
        loadComponent: () =>
          import('./search/search-results/search-results.component')
            .then(m => m.SearchResultsComponent),
      },
    ],
  },
];

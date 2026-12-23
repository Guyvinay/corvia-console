import { Routes } from '@angular/router';

export const agentsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./agents-list/agents-list.component')
        .then(m => m.AgentsListComponent),
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./agent-editor/agent-editor.component')
        .then(m => m.AgentEditorComponent),
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./agent-editor/agent-editor.component')
        .then(m => m.AgentEditorComponent),
  },
];

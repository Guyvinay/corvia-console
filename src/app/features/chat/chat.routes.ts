import { Routes } from '@angular/router';
import { ChatShellComponent } from './chat-shell.component';

export const chatRoutes: Routes = [
  {
    path: '',
    component: ChatShellComponent,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./conversations-panel/conversations-panel.component')
            .then(m => m.ConversationsPanelComponent),
      },
      {
        path: ':peerEmail',
        loadComponent: () =>
          import('./conversations-panel/conversations-panel.component')
            .then(m => m.ConversationsPanelComponent),
      },
    ],
  },
];

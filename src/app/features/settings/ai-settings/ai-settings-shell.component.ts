import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

interface AiSettingsTab {
  label: string;
  icon: string;
  route: string;
  description: string;
}

@Component({
  selector: 'app-ai-settings-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule],
  template: `
    <div class="ai-settings-shell">
      <div class="ai-settings-head">
        <div>
          <h1 class="ai-settings-title">AI Settings</h1>
          <p class="ai-settings-sub">
            Manage named AI agents, knowledge base collections &amp; documents, and connected MCP tool servers in one place.
          </p>
        </div>
      </div>

      <nav class="ai-settings-tabs" aria-label="AI Settings tabs">
        <a
          *ngFor="let tab of tabs"
          class="ai-settings-tab"
          [routerLink]="tab.route"
          routerLinkActive="ai-settings-tab--active"
        >
          <mat-icon>{{ tab.icon }}</mat-icon>
          <span>{{ tab.label }}</span>
        </a>
      </nav>

      <div class="ai-settings-body">
        <router-outlet />
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
    }

    .ai-settings-shell {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
    }

    .ai-settings-head {
      padding: 20px 28px 0;
      flex-shrink: 0;
    }

    .ai-settings-title {
      margin: 0;
      font-size: 19px;
      font-weight: 600;
      color: var(--ff-text-primary);
      letter-spacing: -0.02em;
    }

    .ai-settings-sub {
      margin: 3px 0 0;
      font-size: 13px;
      color: var(--ff-text-secondary);
    }

    .ai-settings-tabs {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 14px 28px 0;
      border-bottom: 1px solid var(--ff-border);
      background: var(--ff-bg);
      flex-shrink: 0;
    }

    .ai-settings-tab {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 9px 14px;
      border-bottom: 2px solid transparent;
      font-size: 13.5px;
      font-weight: 500;
      color: var(--ff-text-secondary);
      text-decoration: none;
      transition: color 0.15s ease, border-color 0.15s ease;

      mat-icon {
        font-size: 17px;
        width: 17px;
        height: 17px;
      }

      &:hover {
        color: var(--ff-text-primary);
      }

      &--active {
        color: var(--ff-accent);
        border-bottom-color: var(--ff-accent);
      }
    }

    .ai-settings-body {
      flex: 1;
      min-height: 0;
      overflow: auto;
    }
  `],
})
export class AiSettingsShellComponent {
  readonly tabs: AiSettingsTab[] = [
    {
      label: 'AI Agents',
      icon: 'smart_toy',
      route: '/settings/ai/agents',
      description: 'Named agents, prompts, API keys & embed widgets',
    },
    {
      label: 'Knowledge Library',
      icon: 'library_books',
      route: '/settings/ai/knowledge',
      description: 'RAG collections, documents & chunks',
    },
    {
      label: 'Tools & APIs',
      icon: 'extension',
      route: '/settings/ai/tools',
      description: 'MCP servers, OpenAPI specs & custom REST tools',
    },
    {
      label: 'LLM Providers',
      icon: 'key',
      route: '/settings/ai/providers',
      description: 'Bring your own OpenAI, Claude & Gemini API keys',
    },
  ];
}

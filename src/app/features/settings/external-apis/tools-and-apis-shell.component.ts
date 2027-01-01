import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-tools-and-apis-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule],
  template: `
    <div class="tools-shell">
      <div class="tools-subnav">
        <a
          *ngIf="isSuperAdmin"
          class="tools-pill"
          routerLink="/settings/ai/tools/mcp"
          routerLinkActive="tools-pill--active"
        >
          <mat-icon>hub</mat-icon>
          <span>MCP Servers</span>
          <span class="tools-pill__tag">Spring / SSE</span>
        </a>
        <a
          class="tools-pill"
          routerLink="/settings/ai/tools/apis"
          routerLinkActive="tools-pill--active"
        >
          <mat-icon>api</mat-icon>
          <span>REST &amp; OpenAPI APIs</span>
          <span class="tools-pill__tag">No JAR</span>
        </a>
      </div>

      <div class="tools-content">
        <router-outlet />
      </div>
    </div>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .tools-shell { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .tools-subnav {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 14px 28px 10px;
      flex-shrink: 0;
    }
    .tools-pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 13px;
      border-radius: 999px;
      border: 0.5px solid var(--ff-border);
      background: var(--ff-surface);
      color: var(--ff-text-secondary);
      font-size: 13px;
      font-weight: 500;
      text-decoration: none;
      transition: all 0.14s ease;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &:hover { border-color: var(--ff-border-hover); color: var(--ff-text-primary); }
      &--active {
        background: var(--ff-accent-light);
        border-color: var(--ff-accent-ring);
        color: var(--ff-accent);
      }
      &__tag {
        font-size: 10px;
        font-weight: 600;
        padding: 1px 6px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.06);
        color: inherit;
      }
    }
    .tools-content { flex: 1; min-height: 0; overflow: auto; }
  `],
})
export class ToolsAndApisShellComponent {
  constructor(private auth: AuthService) {}

  get isSuperAdmin(): boolean {
    return this.auth.isSuperAdmin;
  }
}

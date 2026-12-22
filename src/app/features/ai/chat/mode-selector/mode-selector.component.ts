import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AiChatMode } from '../../models/ai.models';

interface ModeOption {
  mode: AiChatMode;
  label: string;
  icon: string;
  tooltip: string;
}

@Component({
  selector: 'app-mode-selector',
  standalone: true,
  imports: [CommonModule, MatIconModule, MatTooltipModule],
  template: `
    <div class="mode-selector">
      <button *ngFor="let opt of options"
              class="mode-btn"
              [class.mode-btn--active]="current === opt.mode"
              (click)="select(opt.mode)"
              [matTooltip]="opt.tooltip">
        <mat-icon>{{ opt.icon }}</mat-icon>
        <span>{{ opt.label }}</span>
      </button>
    </div>
  `,
  styles: [`
    .mode-selector {
      display: flex;
      gap: 2px;
      background: var(--ff-bg);
      border: 0.5px solid var(--ff-border);
      border-radius: var(--r-lg);
      padding: 3px;
    }
    .mode-btn {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: var(--r-md);
      border: none;
      background: none;
      font-family: 'DM Sans', sans-serif;
      font-size: 12px;
      font-weight: 500;
      color: var(--ff-text-secondary);
      cursor: pointer;
      transition: all 0.1s;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
      &:hover { background: var(--ff-surface); color: var(--ff-text-primary); }
      &--active {
        background: var(--ff-surface);
        color: var(--ff-accent);
        box-shadow: 0 1px 3px rgba(0,0,0,.08);
      }
    }
  `],
})
export class ModeSelectorComponent {
  @Input() current: AiChatMode = 'GENERAL_CHAT';
  @Output() modeChange = new EventEmitter<AiChatMode>();

  options: ModeOption[] = [
    { mode: 'GENERAL_CHAT', label: 'Chat',      icon: 'chat_bubble_outline', tooltip: 'General conversation' },
    { mode: 'ASSISTANT',    label: 'Assistant', icon: 'manage_search',       tooltip: 'Query your workspace data' },
    { mode: 'KNOWLEDGE_QA', label: 'Knowledge', icon: 'menu_book',           tooltip: 'Ask questions across authorized knowledge' },
  ];

  select(mode: AiChatMode): void {
    this.modeChange.emit(mode);
  }
}

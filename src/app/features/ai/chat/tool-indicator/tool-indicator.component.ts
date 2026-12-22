import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { ToolCallIndicator } from '../../models/ai.models';

@Component({
  selector: 'app-tool-indicator',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <!-- Case 1: Single tool call (Compact Pill) -->
    <ng-container *ngIf="items.length === 1">
      <div
        class="tool-pill"
        [class.tool-pill--done]="items[0].status === 'done'"
        [class.tool-pill--failed]="items[0].status === 'failed'"
      >
        <span *ngIf="items[0].status === 'running'" class="pulse-spinner"></span>
        <mat-icon *ngIf="items[0].status === 'done'" class="check-icon">check</mat-icon>
        <mat-icon *ngIf="items[0].status === 'failed'" class="fail-icon">error_outline</mat-icon>
        <span class="tool-pill__label">{{ getSingleDisplayLabel(items[0]) }}</span>
        <span *ngIf="items[0].durationMs" class="duration-badge">{{ items[0].durationMs }}ms</span>
      </div>
    </ng-container>

    <!-- Case 2: Multi-step Autonomous Stepper (2+ tool calls) -->
    <ng-container *ngIf="items.length > 1">
      <div class="stepper-card" [class.stepper-card--streaming]="isStreaming">
        <!-- Header -->
        <div class="stepper-header" (click)="toggleExpand()">
          <div class="header-left">
            <div class="stepper-icon-wrap" [class.pulse]="hasRunningStep">
              <mat-icon>alt_route</mat-icon>
            </div>
            <div class="stepper-title-group">
              <span class="stepper-title">Autonomous Workflow</span>
              <span
                class="stepper-badge"
                [class.stepper-badge--running]="hasRunningStep"
                [class.stepper-badge--done]="!hasRunningStep"
              >
                <span *ngIf="hasRunningStep" class="mini-pulse"></span>
                {{ statusSummary }}
              </span>
            </div>
          </div>

          <button
            type="button"
            class="stepper-toggle-btn"
            (click)="$event.stopPropagation(); toggleExpand()"
          >
            <span>{{ isExpanded ? 'Hide steps' : 'View steps' }}</span>
            <mat-icon class="toggle-icon">{{ isExpanded ? 'expand_less' : 'expand_more' }}</mat-icon>
          </button>
        </div>

        <!-- Stepper Timeline (Collapsible) -->
        <div *ngIf="isExpanded" class="stepper-body">
          <div
            *ngFor="let step of items; let idx = index; let last = last"
            class="step-item"
            [class.step-item--running]="step.status === 'running'"
            [class.step-item--done]="step.status === 'done'"
            [class.step-item--failed]="step.status === 'failed'"
          >
            <!-- Step track / line -->
            <div class="step-track">
              <div class="step-node">
                <span *ngIf="step.status === 'running'" class="pulse-spinner-sm"></span>
                <mat-icon *ngIf="step.status === 'done'">check</mat-icon>
                <mat-icon *ngIf="step.status === 'failed'">error_outline</mat-icon>
              </div>
              <div *ngIf="!last" class="step-line" [class.step-line--done]="step.status === 'done'"></div>
            </div>

            <!-- Step content -->
            <div class="step-details">
              <div class="step-header-row">
                <span class="step-number">Step {{ idx + 1 }}</span>
                <span *ngIf="step.server" class="step-server-tag">{{ step.server }}</span>
                <code class="step-tool-name">{{ step.toolName }}</code>
                <span *ngIf="step.durationMs" class="duration-badge-sm">{{ step.durationMs }}ms</span>
              </div>
              <div class="step-action-desc">
                {{ getStepDescription(step) }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </ng-container>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }

    // ── Single Tool Pill ───────────────────────────────────────────────
    .tool-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 16px;
      background: var(--ff-accent-light, #f5f3ff);
      border: 0.5px solid var(--ff-accent-ring, #ddd6fe);
      color: var(--ff-accent, #6366f1);
      font-size: 11.5px;
      font-weight: 500;
      line-height: 1.2;
      width: fit-content;
      transition: all 0.2s ease;

      &--done {
        background: #f0fdf4;
        border-color: #bbf7d0;
        color: #15803d;
      }

      &--failed {
        background: #fef2f2;
        border-color: #fecaca;
        color: #b91c1c;
      }
    }

    .pulse-spinner {
      width: 10px;
      height: 10px;
      border: 1.5px solid var(--ff-accent-ring, #ddd6fe);
      border-top-color: var(--ff-accent, #6366f1);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      flex-shrink: 0;
    }

    .pulse-spinner-sm {
      width: 8px;
      height: 8px;
      border: 1.5px solid var(--ff-accent-ring, #ddd6fe);
      border-top-color: var(--ff-accent, #6366f1);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      flex-shrink: 0;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    .check-icon {
      font-size: 13px !important;
      width: 13px !important;
      height: 13px !important;
      color: #16a34a;
      flex-shrink: 0;
    }

    .fail-icon {
      font-size: 13px !important;
      width: 13px !important;
      height: 13px !important;
      color: #dc2626;
      flex-shrink: 0;
    }

    .tool-pill__label {
      white-space: nowrap;
    }

    .duration-badge {
      font-size: 10px;
      color: #6b7280;
      background: rgba(0, 0, 0, 0.05);
      padding: 1px 4px;
      border-radius: 4px;
      font-family: monospace;
    }

    .duration-badge-sm {
      font-size: 9.5px;
      color: #6b7280;
      background: var(--ff-surface, #f9fafb);
      border: 0.5px solid var(--ff-border, #e5e7eb);
      padding: 1px 5px;
      border-radius: 4px;
      font-family: monospace;
      margin-left: auto;
    }

    // ── Multi-step Stepper Card ────────────────────────────────────────
    .stepper-card {
      width: 100%;
      max-width: 520px;
      border: 1px solid var(--ff-accent-ring, #ddd6fe);
      border-radius: 10px;
      background: var(--ff-surface, #ffffff);
      overflow: hidden;
      margin-bottom: 6px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.03);
      transition: all 0.2s ease;

      &--streaming {
        border-color: var(--ff-accent, #6366f1);
      }
    }

    .stepper-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 7px 12px;
      background: #faf8ff;
      border-bottom: 0.5px solid var(--ff-border, #e5e7eb);
      cursor: pointer;
      user-select: none;

      &:hover {
        background: #f5f0ff;
      }
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .stepper-icon-wrap {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      background: var(--ff-accent-light, #f5f3ff);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--ff-accent, #6366f1);

      mat-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
      }

      &.pulse {
        animation: subtlePulse 1.5s infinite;
      }
    }

    @keyframes subtlePulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.75; transform: scale(1.06); }
    }

    .stepper-title-group {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .stepper-title {
      font-size: 11.5px;
      font-weight: 600;
      color: var(--ff-text-primary, #1e293b);
    }

    .stepper-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 10.5px;
      font-weight: 500;
      padding: 1px 7px;
      border-radius: 12px;
      background: var(--ff-border, #e5e7eb);
      color: var(--ff-text-secondary, #475569);

      &--running {
        background: #eef2ff;
        color: #4f46e5;
        border: 0.5px solid #c7d2fe;
      }

      &--done {
        background: #ecfdf5;
        color: #059669;
        border: 0.5px solid #a7f3d0;
      }
    }

    .mini-pulse {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #4f46e5;
      animation: spin 1s linear infinite;
    }

    .stepper-toggle-btn {
      display: flex;
      align-items: center;
      gap: 2px;
      background: transparent;
      border: none;
      font-size: 10.5px;
      color: var(--ff-text-secondary, #64748b);
      cursor: pointer;
      padding: 2px 6px;
      border-radius: 4px;

      &:hover {
        background: rgba(0, 0, 0, 0.04);
        color: var(--ff-text-primary, #1e293b);
      }

      .toggle-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
      }
    }

    // ── Stepper Timeline Body ──────────────────────────────────────────
    .stepper-body {
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
      gap: 0;
    }

    .step-item {
      display: flex;
      gap: 10px;
      position: relative;
    }

    .step-track {
      display: flex;
      flex-direction: column;
      align-items: center;
      width: 16px;
      flex-shrink: 0;
    }

    .step-node {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      margin-top: 1px;

      mat-icon {
        font-size: 11px;
        width: 11px;
        height: 11px;
      }
    }

    .step-item--running .step-node {
      background: #eff6ff;
      border-color: #3b82f6;
    }

    .step-item--done .step-node {
      background: #dcfce7;
      border-color: #86efac;
      color: #16a34a;
    }

    .step-item--failed .step-node {
      background: #fee2e2;
      border-color: #fca5a5;
      color: #dc2626;
    }

    .step-line {
      width: 1.5px;
      flex: 1;
      min-height: 14px;
      background: #e2e8f0;
      margin: 2px 0;

      &--done {
        background: #86efac;
      }
    }

    .step-details {
      flex: 1;
      padding-bottom: 8px;
    }

    .step-header-row {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .step-number {
      font-size: 10px;
      font-weight: 700;
      color: #94a3b8;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .step-server-tag {
      font-size: 9.5px;
      font-weight: 500;
      color: #475569;
      background: #f1f5f9;
      border: 0.5px solid #cbd5e1;
      padding: 0 5px;
      border-radius: 4px;
    }

    .step-tool-name {
      font-size: 11px;
      font-weight: 600;
      color: var(--ff-accent, #6366f1);
      font-family: monospace;
    }

    .step-action-desc {
      font-size: 11px;
      color: var(--ff-text-secondary, #64748b);
      margin-top: 1px;
      line-height: 1.3;
    }
  `]
})
export class ToolIndicatorComponent implements OnChanges {
  @Input() indicator?: ToolCallIndicator;
  @Input() toolCalls?: ToolCallIndicator[];
  @Input() isStreaming = false;

  isExpanded = true;
  private userToggled = false;

  get items(): ToolCallIndicator[] {
    if (this.toolCalls && this.toolCalls.length > 0) {
      return this.toolCalls;
    }
    if (this.indicator) {
      return [this.indicator];
    }
    return [];
  }

  get hasRunningStep(): boolean {
    return this.items.some(s => s.status === 'running');
  }

  get completedStepsCount(): number {
    return this.items.filter(s => s.status === 'done').length;
  }

  get statusSummary(): string {
    if (this.hasRunningStep) {
      const runningIdx = this.items.findIndex(s => s.status === 'running') + 1;
      return `Step ${runningIdx} of ${this.items.length} executing…`;
    }
    const failedCount = this.items.filter(s => s.status === 'failed').length;
    if (failedCount > 0) {
      return `${this.completedStepsCount}/${this.items.length} completed (${failedCount} failed)`;
    }
    return `${this.items.length} of ${this.items.length} steps completed`;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isStreaming'] && !changes['isStreaming'].currentValue && !this.userToggled) {
      // Auto-collapse when streaming completes if more than 1 item
      if (this.items.length > 1) {
        this.isExpanded = false;
      }
    }
  }

  toggleExpand(): void {
    this.userToggled = true;
    this.isExpanded = !this.isExpanded;
  }

  getSingleDisplayLabel(item: ToolCallIndicator): string {
    if (item.status === 'done') {
      const clean = item.label ? item.label.replace(/…$/, '') : item.toolName;
      return clean.startsWith('Executing ') ? clean.replace('Executing ', 'Used ') : clean;
    }
    if (item.status === 'failed') {
      return `Failed to execute ${item.toolName}`;
    }
    return item.label || `Running ${item.toolName}…`;
  }

  getStepDescription(item: ToolCallIndicator): string {
    if (item.status === 'done') {
      const clean = item.label ? item.label.replace(/…$/, '') : item.toolName;
      return clean.startsWith('Executing ') ? clean.replace('Executing ', 'Completed ') : clean;
    }
    if (item.status === 'failed') {
      return `Execution encountered an error`;
    }
    return item.label || `Executing ${item.toolName}…`;
  }
}

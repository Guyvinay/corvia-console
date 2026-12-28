import {
  Component, Input, ChangeDetectionStrategy, OnChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { TimeSeriesPoint } from '../dashboard.models';

export type ChartMetric = 'totalTokens' | 'requests' | 'toolCalls';

@Component({
  selector: 'app-usage-trend-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="utc-card">
      <div class="utc-header">
        <div class="utc-title-group">
          <div class="utc-title-row">
            <mat-icon class="utc-icon">monitoring</mat-icon>
            <h3 class="utc-title">{{ title }}</h3>
          </div>
          <span class="utc-sub" *ngIf="subtitle">{{ subtitle }}</span>
        </div>
        <div class="utc-toggle" role="tablist" aria-label="Chart metric">
          <button
            type="button"
            *ngFor="let m of metrics"
            class="utc-pill"
            [class.utc-pill--active]="metric === m.key"
            (click)="setMetric(m.key)"
          >
            {{ m.label }}
          </button>
        </div>
      </div>

      <div class="utc-empty" *ngIf="!hasData">
        <mat-icon>insights</mat-icon>
        <p>No activity recorded in this window yet.</p>
        <span>Start a chat with an agent or call an embedded widget to populate live metrics.</span>
      </div>

      <div class="utc-body" *ngIf="hasData" (mouseleave)="hoveredIndex = null">
        <!-- Hover Tooltip -->
        <div
          class="utc-tooltip"
          *ngIf="hoveredPoint as hp"
          [style.left.%]="tooltipLeftPct"
        >
          <div class="utc-tooltip__date">{{ hp.label }}</div>
          <div class="utc-tooltip__row">
            <span>Tokens</span>
            <strong>{{ formatCompact(hp.totalTokens) }}</strong>
          </div>
          <div class="utc-tooltip__row">
            <span>Requests</span>
            <strong>{{ formatCompact(hp.requests) }}</strong>
          </div>
          <div class="utc-tooltip__row">
            <span>Tool calls</span>
            <strong>{{ formatCompact(hp.toolCalls) }}</strong>
          </div>
          <div class="utc-tooltip__row" *ngIf="hp.errors > 0">
            <span class="utc-err">Errors</span>
            <strong class="utc-err">{{ hp.errors }}</strong>
          </div>
          <div class="utc-tooltip__row" *ngIf="hp.avgLatencyMs > 0">
            <span>Avg latency</span>
            <strong>{{ formatLatency(hp.avgLatencyMs) }}</strong>
          </div>
        </div>

        <svg class="utc-svg" [attr.viewBox]="'0 0 ' + width + ' ' + height" preserveAspectRatio="none">
          <defs>
            <linearGradient [attr.id]="gradId" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" [attr.stop-color]="activeColor" stop-opacity="0.26" />
              <stop offset="100%" [attr.stop-color]="activeColor" stop-opacity="0.01" />
            </linearGradient>
          </defs>

          <!-- Horizontal grid lines -->
          <line
            *ngFor="let g of gridLines"
            [attr.x1]="padX"
            [attr.x2]="width - padX"
            [attr.y1]="g.y"
            [attr.y2]="g.y"
            class="utc-grid"
          />

          <!-- Area fill -->
          <path [attr.d]="areaPath" [attr.fill]="'url(#' + gradId + ')'" />

          <!-- Line stroke -->
          <path
            [attr.d]="linePath"
            fill="none"
            [attr.stroke]="activeColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!-- Hover guide -->
          <line
            *ngIf="hoveredIndex !== null && coords[hoveredIndex]"
            [attr.x1]="coords[hoveredIndex].x"
            [attr.x2]="coords[hoveredIndex].x"
            [attr.y1]="padTop"
            [attr.y2]="height - padBottom"
            class="utc-hover-line"
          />

          <!-- Active point marker -->
          <circle
            *ngIf="hoveredIndex !== null && coords[hoveredIndex]"
            [attr.cx]="coords[hoveredIndex].x"
            [attr.cy]="coords[hoveredIndex].y"
            r="5"
            [attr.fill]="activeColor"
            stroke="#fff"
            stroke-width="2"
          />

          <!-- Invisible hit bands -->
          <rect
            *ngFor="let band of hitBands; let i = index"
            [attr.x]="band.x"
            y="0"
            [attr.width]="band.w"
            [attr.height]="height"
            fill="transparent"
            (mouseenter)="hoveredIndex = i"
          />
        </svg>

        <!-- Y axis labels -->
        <div class="utc-y-labels" aria-hidden="true">
          <span>{{ formatCompact(maxVal) }}</span>
          <span>{{ formatCompact(Math.round(maxVal / 2)) }}</span>
          <span>0</span>
        </div>

        <!-- X axis labels -->
        <div class="utc-x-labels">
          <span *ngFor="let xl of xLabels">{{ xl }}</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .utc-card {
      background: var(--ff-surface, #fff);
      border: 1px solid var(--ff-border, #e5e7eb);
      border-radius: var(--r-xl, 16px);
      padding: 18px 20px 14px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .utc-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .utc-title-group { display: flex; flex-direction: column; gap: 2px; }
    .utc-title-row { display: flex; align-items: center; gap: 8px; }
    .utc-icon { font-size: 19px; width: 19px; height: 19px; color: #4338ca; }
    .utc-title { margin: 0; font-size: 14.5px; font-weight: 600; color: var(--ff-text, #111827); }
    .utc-sub { font-size: 12px; color: var(--ff-text-secondary, #6b7280); padding-left: 27px; }
    .utc-toggle {
      display: inline-flex;
      background: var(--ff-bg, #f4f4f8);
      border: 1px solid var(--ff-border, #e5e7eb);
      border-radius: 10px;
      padding: 2px;
      gap: 2px;
    }
    .utc-pill {
      border: none;
      background: transparent;
      color: var(--ff-text-secondary, #6b7280);
      font-size: 11.5px;
      font-weight: 500;
      padding: 5px 10px;
      border-radius: 8px;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .utc-pill:hover { color: var(--ff-text, #111827); }
    .utc-pill--active {
      background: #fff;
      color: #4338ca;
      box-shadow: 0 1px 3px rgba(17, 24, 39, 0.08);
      font-weight: 600;
    }
    .utc-body {
      position: relative;
      padding-left: 38px;
      padding-top: 6px;
    }
    .utc-svg {
      width: 100%;
      height: 196px;
      display: block;
      overflow: visible;
    }
    .utc-grid {
      stroke: #e5e7eb;
      stroke-dasharray: 3 4;
      stroke-width: 1;
    }
    .utc-hover-line {
      stroke: #a5b4fc;
      stroke-width: 1.5;
      stroke-dasharray: 3 3;
    }
    .utc-y-labels {
      position: absolute;
      left: 0;
      top: 10px;
      bottom: 24px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      font-size: 10.5px;
      color: #9ca3af;
      width: 32px;
      text-align: right;
      pointer-events: none;
    }
    .utc-x-labels {
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      color: #9ca3af;
      margin-top: 6px;
      padding: 0 4px;
    }
    .utc-tooltip {
      position: absolute;
      top: -6px;
      transform: translateX(-50%);
      background: #1e1b4b;
      color: #fff;
      border-radius: 10px;
      padding: 8px 11px;
      font-size: 11px;
      min-width: 132px;
      box-shadow: 0 10px 24px rgba(15, 23, 42, 0.25);
      pointer-events: none;
      z-index: 10;
    }
    .utc-tooltip__date {
      font-weight: 600;
      color: #c7d2fe;
      margin-bottom: 4px;
      border-bottom: 1px solid rgba(255,255,255,0.12);
      padding-bottom: 3px;
    }
    .utc-tooltip__row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      line-height: 1.55;
    }
    .utc-err { color: #fca5a5; }
    .utc-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 44px 16px;
      color: #6b7280;
      text-align: center;
    }
    .utc-empty mat-icon { font-size: 30px; width: 30px; height: 30px; color: #a5b4fc; }
    .utc-empty p { margin: 0; font-size: 13px; font-weight: 600; color: #374151; }
    .utc-empty span { font-size: 12px; max-width: 340px; }
  `],
})
export class UsageTrendChartComponent implements OnChanges {
  @Input() points: TimeSeriesPoint[] = [];
  @Input() title = 'AI Usage Trend';
  @Input() subtitle = 'Tokens, requests & tool calls over time';

  readonly Math = Math;
  readonly width = 720;
  readonly height = 196;
  readonly padX = 8;
  readonly padTop = 10;
  readonly padBottom = 10;
  readonly gradId = `utcGrad_${Math.random().toString(36).slice(2, 8)}`;

  readonly metrics: { key: ChartMetric; label: string; color: string }[] = [
    { key: 'totalTokens', label: 'Tokens', color: '#4338ca' },
    { key: 'requests', label: 'Requests', color: '#059669' },
    { key: 'toolCalls', label: 'Tool Calls', color: '#7c3aed' },
  ];

  metric: ChartMetric = 'totalTokens';
  hoveredIndex: number | null = null;

  coords: { x: number; y: number; value: number }[] = [];
  hitBands: { x: number; w: number }[] = [];
  gridLines: { y: number }[] = [];
  xLabels: string[] = [];
  linePath = '';
  areaPath = '';
  maxVal = 10;

  ngOnChanges(): void {
    this.recompute();
  }

  setMetric(m: ChartMetric): void {
    this.metric = m;
    this.recompute();
  }

  get activeColor(): string {
    return this.metrics.find(m => m.key === this.metric)?.color ?? '#4338ca';
  }

  get hasData(): boolean {
    return (this.points ?? []).some(p => (p.totalTokens + p.requests + p.toolCalls) > 0);
  }

  get hoveredPoint(): TimeSeriesPoint | null {
    if (this.hoveredIndex === null || !this.points?.[this.hoveredIndex]) return null;
    return this.points[this.hoveredIndex];
  }

  get tooltipLeftPct(): number {
    if (this.hoveredIndex === null || !this.points?.length) return 50;
    const raw = (this.hoveredIndex / Math.max(1, this.points.length - 1)) * 100;
    return Math.min(86, Math.max(14, raw));
  }

  private recompute(): void {
    const pts = this.points ?? [];
    if (!pts.length) {
      this.coords = [];
      this.hitBands = [];
      this.linePath = '';
      this.areaPath = '';
      this.xLabels = [];
      return;
    }

    const usableW = this.width - this.padX * 2;
    const usableH = this.height - this.padTop - this.padBottom;
    const values = pts.map(p => Number(p[this.metric] ?? 0));
    const peak = Math.max(...values, 0);
    this.maxVal = peak > 0 ? peak : 10;

    this.gridLines = [
      { y: this.padTop },
      { y: this.padTop + usableH / 2 },
      { y: this.padTop + usableH },
    ];

    const stepX = pts.length > 1 ? usableW / (pts.length - 1) : 0;
    this.coords = pts.map((p, i) => {
      const val = Number(p[this.metric] ?? 0);
      const x = pts.length > 1 ? this.padX + i * stepX : this.width / 2;
      const y = this.padTop + usableH - (val / this.maxVal) * usableH;
      return { x, y, value: val };
    });

    const bandW = pts.length > 1 ? usableW / pts.length : usableW;
    this.hitBands = this.coords.map((c, i) => ({
      x: i === 0 ? 0 : Math.max(0, c.x - bandW / 2),
      w: bandW,
    }));

    this.linePath = this.coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    const baseLine = (this.padTop + usableH).toFixed(1);
    const firstX = this.coords[0].x.toFixed(1);
    const lastX = this.coords[this.coords.length - 1].x.toFixed(1);
    this.areaPath = `${this.linePath} L ${lastX} ${baseLine} L ${firstX} ${baseLine} Z`;

    // Sample up to 6 clean x-axis labels
    const labelCount = Math.min(6, pts.length);
    if (labelCount === pts.length) {
      this.xLabels = pts.map(p => p.label);
    } else {
      const out: string[] = [];
      for (let i = 0; i < labelCount; i++) {
        const idx = Math.round((i * (pts.length - 1)) / (labelCount - 1));
        out.push(pts[idx].label);
      }
      this.xLabels = out;
    }
  }

  formatCompact(n: number): string {
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
    if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
    return String(n);
  }

  formatLatency(ms: number): string {
    if (ms >= 1000) return (ms / 1000).toFixed(1) + 's';
    return `${ms}ms`;
  }
}

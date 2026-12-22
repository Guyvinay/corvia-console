import { Component, Inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AiService } from '../../services/ai.service';
import { AuthService } from '../../../../core/services/auth.service';
import {
  McpStatusResponse,
  McpServerStatus,
  McpToolSummary,
  McpResourceItem,
  AuditLogPage
} from '../../models/ai.models';

export interface McpStatusDialogData {
  initialStatus?: McpStatusResponse | null;
}

export type McpDialogTab = 'tools' | 'resources' | 'audit';

export interface ResourceInspectState {
  loading: boolean;
  content: string;
  error?: string;
}

@Component({
  selector: 'app-mcp-status-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatIconModule,
    MatTooltipModule,
  ],
  template: `
    <div class="mcp-dialog">
      <!-- Dialog Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-wrap">
            <mat-icon class="header-icon">hub</mat-icon>
          </div>
          <div>
            <h2 class="dialog-title">Connected MCP Microservices & Tools</h2>
            <p class="dialog-subtitle">
              Model Context Protocol tools, live resources, and governance audit trail
            </p>
          </div>
        </div>
        <div class="header-right">
          <button type="button" class="settings-link-btn" (click)="goToSettings()" matTooltip="Manage MCP Microservices in Settings">
            <mat-icon>settings</mat-icon>
            <span>Manage Servers</span>
          </button>
          <button type="button" class="close-btn" (click)="close()" matTooltip="Close">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>

      <!-- Quick Metrics Bar -->
      <div class="metrics-bar">
        <div class="metric-card">
          <div class="metric-icon metric-icon--servers">
            <mat-icon>dns</mat-icon>
          </div>
          <div class="metric-info">
            <span class="metric-val">
              {{ status?.connectedServers || 0 }} / {{ status?.totalConfiguredServers || 0 }}
            </span>
            <span class="metric-label">Servers Connected</span>
          </div>
        </div>

        <div class="metric-card">
          <div class="metric-icon metric-icon--tools">
            <mat-icon>construction</mat-icon>
          </div>
          <div class="metric-info">
            <span class="metric-val">{{ status?.totalDiscoveredTools || 0 }}</span>
            <span class="metric-label">Discovered Tools</span>
          </div>
        </div>

        <div class="metric-card">
          <div class="metric-icon metric-icon--resources">
            <mat-icon>inventory_2</mat-icon>
          </div>
          <div class="metric-info">
            <span class="metric-val">{{ totalResourcesCount }}</span>
            <span class="metric-label">Live Resources</span>
          </div>
        </div>

        <div class="metric-card metric-card--actions">
          <button
            type="button"
            class="refresh-btn"
            [disabled]="isRefreshing || !canRefresh"
            (click)="refreshAll()"
            matTooltip="Trigger reconnection & rediscover all tools and resources"
          >
            <mat-icon class="refresh-icon" [class.spin]="isRefreshing">refresh</mat-icon>
            <span>{{ isRefreshing ? 'Refreshing...' : 'Refresh' }}</span>
          </button>
        </div>
      </div>

      <!-- Navigation Tabs -->
      <div class="dialog-tabs">
        <button
          type="button"
          class="tab-btn"
          [class.active]="activeTab === 'tools'"
          (click)="setActiveTab('tools')"
        >
          <mat-icon>construction</mat-icon>
          <span>Tools & Actions</span>
          <span class="tab-badge">{{ status?.totalDiscoveredTools || 0 }}</span>
        </button>

        <button
          type="button"
          class="tab-btn"
          [class.active]="activeTab === 'resources'"
          (click)="setActiveTab('resources')"
        >
          <mat-icon>inventory_2</mat-icon>
          <span>Live Resources</span>
          <span class="tab-badge" *ngIf="totalResourcesCount > 0">{{ totalResourcesCount }}</span>
        </button>

        <button
          type="button"
          class="tab-btn"
          [class.active]="activeTab === 'audit'"
          (click)="setActiveTab('audit')"
        >
          <mat-icon>verified_user</mat-icon>
          <span>AI Audit Logs</span>
          <span class="tab-badge" *ngIf="auditPage?.totalElements">{{ auditPage?.totalElements }}</span>
        </button>
      </div>

      <!-- Search & Filter Bar (Tools & Resources tabs) -->
      <div class="filter-bar" *ngIf="activeTab !== 'audit'">
        <div class="search-wrap">
          <mat-icon class="search-icon">search</mat-icon>
          <input
            type="text"
            class="search-input"
            [placeholder]="activeTab === 'tools' ? 'Search tools by name or description…' : 'Search resources by name or URI…'"
            [(ngModel)]="searchQuery"
            (ngModelChange)="onSearchChange()"
          />
          <button type="button" *ngIf="searchQuery" class="clear-search" (click)="searchQuery = ''; onSearchChange()">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>

      <!-- Dialog Body -->
      <div class="dialog-body">
        <div *ngIf="loading && !status && !auditPage" class="loading-state">
          <mat-icon class="spin">sync</mat-icon>
          <span>Loading MCP microservices data…</span>
        </div>

        <div *ngIf="errorMessage" class="error-banner">
          <mat-icon>error_outline</mat-icon>
          <span>{{ errorMessage }}</span>
        </div>

        <!-- ══════════════════════════════════════════════════════════════════ -->
        <!-- TAB 1: TOOLS & ACTIONS                                            -->
        <!-- ══════════════════════════════════════════════════════════════════ -->
        <div *ngIf="activeTab === 'tools'">
          <div *ngIf="status?.servers?.length" class="servers-list">
            <div
              *ngFor="let server of filteredServers"
              class="server-card"
              [class.server-card--error]="server.status === 'ERROR'"
            >
              <!-- Server Row Header -->
              <div class="server-header" (click)="toggleServer(server.name)">
                <div class="server-main">
                  <span
                    class="status-dot"
                    [class.status-dot--connected]="server.status === 'CONNECTED'"
                    [class.status-dot--error]="server.status === 'ERROR'"
                  ></span>
                  <div class="server-title-group">
                    <span class="server-name">{{ formatServerName(server.name) }}</span>
                    <span class="server-url">{{ server.url }}</span>
                  </div>
                </div>

                <div class="server-meta">
                  <span
                    class="status-badge"
                    [class.status-badge--connected]="server.status === 'CONNECTED'"
                    [class.status-badge--error]="server.status === 'ERROR'"
                  >
                    {{ server.status }}
                  </span>
                  <span class="tool-count-badge">
                    <mat-icon>build</mat-icon>
                    {{ server.tools?.length || 0 }} tools
                  </span>
                  <mat-icon class="chevron-icon">
                    {{ isExpanded(server.name) ? 'expand_less' : 'expand_more' }}
                  </mat-icon>
                </div>
              </div>

              <!-- Error banner inside server -->
              <div *ngIf="server.errorMessage" class="server-error-detail">
                <mat-icon>warning</mat-icon>
                <span>{{ server.errorMessage }}</span>
              </div>

              <!-- Server Tools List -->
              <div *ngIf="isExpanded(server.name)" class="tools-wrapper">
                <div *ngIf="!server.tools?.length" class="no-tools">
                  No tools registered on this microservice.
                </div>

                <div *ngFor="let tool of server.tools" class="tool-item">
                  <div class="tool-info">
                    <div class="tool-name-row">
                      <span class="tool-name">{{ tool.name }}</span>
                      <span class="tool-scope-tag">{{ server.name }}</span>
                    </div>
                    <div class="tool-desc">{{ tool.description }}</div>
                  </div>
                  <button
                    type="button"
                    class="tool-use-btn"
                    (click)="useTool(tool, server.name, $event)"
                    matTooltip="Test this tool in Formix AI chat"
                  >
                    <mat-icon>send</mat-icon>
                    <span>Prompt</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div *ngIf="status && (!filteredServers || filteredServers.length === 0)" class="empty-results">
            <mat-icon>search_off</mat-icon>
            <span>No tools match "{{ searchQuery }}"</span>
          </div>
        </div>

        <!-- ══════════════════════════════════════════════════════════════════ -->
        <!-- TAB 2: LIVE RESOURCES                                             -->
        <!-- ══════════════════════════════════════════════════════════════════ -->
        <div *ngIf="activeTab === 'resources'" class="resources-tab">
          <div *ngIf="loadingResources" class="loading-state">
            <mat-icon class="spin">sync</mat-icon>
            <span>Querying live resources across connected microservices…</span>
          </div>

          <div *ngIf="!loadingResources && serverResourceEntries.length === 0" class="empty-results">
            <mat-icon>inventory_2</mat-icon>
            <span>No live resources discovered on registered microservices.</span>
          </div>

          <div *ngIf="!loadingResources && serverResourceEntries.length > 0" class="resources-list">
            <div *ngFor="let entry of filteredResourceEntries; trackBy: trackByServer" class="server-card">
              <div class="server-header" (click)="toggleServer('res_' + entry.serverName)">
                <div class="server-main">
                  <span class="status-dot status-dot--connected"></span>
                  <div class="server-title-group">
                    <span class="server-name">{{ formatServerName(entry.serverName) }}</span>
                    <span class="server-url">Live resource provider</span>
                  </div>
                </div>

                <div class="server-meta">
                  <span class="resource-count-badge">
                    <mat-icon>inventory_2</mat-icon>
                    {{ entry.resources.length }} resources
                  </span>
                  <mat-icon class="chevron-icon">
                    {{ isExpanded('res_' + entry.serverName) ? 'expand_less' : 'expand_more' }}
                  </mat-icon>
                </div>
              </div>

              <div *ngIf="isExpanded('res_' + entry.serverName)" class="tools-wrapper">
                <div *ngFor="let res of entry.resources; trackBy: trackByResource" class="resource-group-block">
                  <div class="resource-item">
                    <div class="resource-info">
                      <div class="resource-title-row">
                        <span class="resource-name">{{ res.name }}</span>
                        <code class="resource-uri-tag">{{ res.uri }}</code>
                        <span *ngIf="res.mimeType" class="resource-mime-tag">{{ res.mimeType }}</span>
                      </div>
                      <div class="resource-desc" *ngIf="res.description">{{ res.description }}</div>
                    </div>

                    <div class="resource-actions">
                      <button
                        type="button"
                        class="inspect-btn"
                        [class.active]="isResourceInspected(res.uri)"
                        (click)="toggleInspect(entry.serverName, res, $event)"
                        title="Live inspect resource payload"
                      >
                        <mat-icon>{{ isResourceInspected(res.uri) ? 'visibility_off' : 'visibility' }}</mat-icon>
                        <span>{{ isResourceInspected(res.uri) ? 'Hide' : 'Inspect' }}</span>
                      </button>
                      <button
                        type="button"
                        class="tool-use-btn"
                        (click)="askAiAboutResource(entry.serverName, res, $event)"
                        title="Ask Formix AI to analyze this live resource"
                      >
                        <mat-icon>psychology</mat-icon>
                        <span>Ask AI</span>
                      </button>
                    </div>
                  </div>

                  <!-- Inline Inspected Payload Drawer -->
                  <div *ngIf="isResourceInspected(res.uri)" class="resource-inline-drawer">
                    <div class="drawer-header-mini">
                      <span class="drawer-title-mini">Live Payload: <code>{{ res.uri }}</code></span>
                      <button type="button" class="drawer-close-btn" (click)="toggleInspect(entry.serverName, res, $event)">
                        <mat-icon>close</mat-icon>
                      </button>
                    </div>
                    <div *ngIf="inspectMap[res.uri]?.loading" class="inspect-loading">
                      <mat-icon class="spin">sync</mat-icon>
                      <span>Reading live resource from {{ entry.serverName }}…</span>
                    </div>
                    <pre *ngIf="!inspectMap[res.uri]?.loading && inspectMap[res.uri]?.content" class="resource-code">{{ inspectMap[res.uri].content }}</pre>
                    <div *ngIf="!inspectMap[res.uri]?.loading && inspectMap[res.uri]?.error" class="inspect-error">
                      <mat-icon>error_outline</mat-icon>
                      <span>{{ inspectMap[res.uri].error }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- ══════════════════════════════════════════════════════════════════ -->
        <!-- TAB 3: AI AUDIT LOGS                                              -->
        <!-- ══════════════════════════════════════════════════════════════════ -->
        <div *ngIf="activeTab === 'audit'" class="audit-tab">
          <div class="audit-header-bar">
            <span class="audit-summary-label">
              Showing {{ auditPage?.content?.length || 0 }} of {{ auditPage?.totalElements || 0 }} AI actions tracked in PostgreSQL
            </span>
            <div class="audit-btn-group">
              <button
                type="button"
                class="audit-action-btn"
                [disabled]="runningMonitor"
                (click)="triggerProactiveMonitor()"
                title="Trigger immediate proactive background health & resource check"
              >
                <mat-icon [class.spin]="runningMonitor">health_and_safety</mat-icon>
                <span>{{ runningMonitor ? 'Checking…' : 'Run Health Check' }}</span>
              </button>
              <button type="button" class="audit-refresh-btn" (click)="loadAuditLogs(0)" title="Refresh audit trail">
                <mat-icon [class.spin]="loadingAudit">refresh</mat-icon>
                <span>Refresh Logs</span>
              </button>
            </div>
          </div>

          <div *ngIf="loadingAudit" class="loading-state">
            <mat-icon class="spin">sync</mat-icon>
            <span>Loading AI audit trail…</span>
          </div>

          <div *ngIf="!loadingAudit && (!auditPage?.content || auditPage?.content?.length === 0)" class="empty-results">
            <mat-icon>history_toggle_off</mat-icon>
            <span>No AI tool executions or resource reads recorded yet.</span>
          </div>

          <div *ngIf="!loadingAudit && auditPage?.content && auditPage!.content.length > 0" class="audit-table-wrapper">
            <table class="audit-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Timestamp</th>
                  <th>Target Microservice</th>
                  <th>Action / Resource</th>
                  <th>Type</th>
                  <th>Latency</th>
                </tr>
              </thead>
              <tbody>
                <ng-container *ngFor="let log of auditPage!.content">
                  <tr class="audit-row" (click)="toggleAuditDetail(log.id)">
                    <td>
                      <span
                        class="status-pill"
                        [class.status-pill--success]="log.status === 'SUCCESS'"
                        [class.status-pill--failed]="log.status === 'FAILED'"
                        [class.status-pill--anomaly]="log.status === 'ANOMALY_DETECTED'"
                      >
                        {{ log.status }}
                      </span>
                    </td>
                    <td class="audit-time">{{ log.createdAt | date:'short' }}</td>
                    <td>
                      <span class="audit-server-badge">{{ log.serverName }}</span>
                    </td>
                    <td class="audit-action-cell">
                      <code class="audit-action-code">{{ log.toolName }}</code>
                    </td>
                    <td>
                      <span
                        class="audit-type-badge"
                        [class.audit-type-badge--resource]="log.toolType === 'RESOURCE'"
                        [class.audit-type-badge--monitor]="log.toolType === 'MONITOR'"
                      >
                        {{ log.toolType }}
                      </span>
                    </td>
                    <td class="audit-latency">
                      {{ log.executionTimeMs != null ? log.executionTimeMs + ' ms' : '-' }}
                    </td>
                  </tr>
                  <tr *ngIf="expandedAuditIds[log.id]" class="audit-detail-row">
                    <td colspan="6">
                      <div class="audit-detail-content">
                        <div class="audit-detail-item" *ngIf="log.conversationId">
                          <span class="detail-label">Conversation ID:</span>
                          <code>{{ log.conversationId }}</code>
                        </div>
                        <div class="audit-detail-item" *ngIf="log.userId">
                          <span class="detail-label">User ID:</span>
                          <code>{{ log.userId }}</code>
                        </div>
                        <div class="audit-detail-item" *ngIf="log.tenantId">
                          <span class="detail-label">Tenant ID:</span>
                          <code>{{ log.tenantId }}</code>
                        </div>
                        <div class="audit-detail-item error-text" *ngIf="log.errorMessage">
                          <span class="detail-label">Error:</span>
                          <span>{{ log.errorMessage }}</span>
                        </div>
                      </div>
                    </td>
                  </tr>
                </ng-container>
              </tbody>
            </table>

            <!-- Pagination -->
            <div class="audit-pagination" *ngIf="auditPage && auditPage.totalPages > 1">
              <button
                type="button"
                class="page-btn"
                [disabled]="auditPage.number === 0"
                (click)="loadAuditLogs(auditPage.number - 1)"
              >
                Previous
              </button>
              <span class="page-info">
                Page {{ auditPage.number + 1 }} of {{ auditPage.totalPages }}
              </span>
              <button
                type="button"
                class="page-btn"
                [disabled]="auditPage.number >= auditPage.totalPages - 1"
                (click)="loadAuditLogs(auditPage.number + 1)"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Dialog Footer -->
      <div class="dialog-footer">
        <span class="footer-hint">
          Microservices expose tools dynamically via <code>&#64;McpTool</code> and resources via <code>uri</code>.
        </span>
        <button type="button" class="ff-btn primary" (click)="close()">Done</button>
      </div>
    </div>
  `,
  styles: [`
    .mcp-dialog {
      display: flex;
      flex-direction: column;
      max-height: 88vh;
      background: var(--ff-surface);
      color: var(--ff-text-primary);
      border-radius: var(--r-xl);
      overflow: hidden;
      font-family: 'DM Sans', sans-serif;
    }

    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 24px 12px;
      border-bottom: 0.5px solid var(--ff-border);
    }

    .header-right {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .settings-link-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 10px;
      border-radius: var(--r-md);
      border: 0.5px solid var(--ff-border);
      background: var(--ff-surface);
      color: var(--ff-text-secondary);
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.15s ease;
      mat-icon { font-size: 15px; width: 15px; height: 15px; }
      &:hover { background: var(--ff-bg); color: var(--ff-accent); border-color: var(--ff-accent); }
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .header-icon-wrap {
      width: 40px;
      height: 40px;
      border-radius: var(--r-md);
      background: var(--ff-accent-light);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .header-icon {
      font-size: 22px;
      width: 22px;
      height: 22px;
      color: var(--ff-accent);
    }

    .dialog-title {
      font-size: 16px;
      font-weight: 600;
      margin: 0;
      color: var(--ff-text-primary);
    }

    .dialog-subtitle {
      font-size: 12px;
      color: var(--ff-text-secondary);
      margin: 2px 0 0;
    }

    .close-btn {
      width: 32px;
      height: 32px;
      border-radius: var(--r-md);
      border: 0.5px solid var(--ff-border);
      background: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--ff-text-secondary);
      transition: background 0.15s;

      &:hover {
        background: var(--ff-bg);
        color: var(--ff-text-primary);
      }
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
    }

    // ── Metrics Bar ──
    .metrics-bar {
      display: flex;
      gap: 12px;
      padding: 12px 24px;
      background: var(--ff-bg);
      border-bottom: 0.5px solid var(--ff-border);
    }

    .metric-card {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 14px;
      background: var(--ff-surface);
      border: 0.5px solid var(--ff-border);
      border-radius: var(--r-md);
      flex: 1;

      &--actions {
        flex: 0 0 auto;
        justify-content: flex-end;
        background: transparent;
        border: none;
        padding: 0;
      }
    }

    .metric-icon {
      width: 32px;
      height: 32px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;

      &--servers {
        background: #e0f2fe;
        color: #0284c7;
      }
      &--tools {
        background: #fef3c7;
        color: #d97706;
      }
      &--resources {
        background: #dcfce7;
        color: #16a34a;
      }
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
    }

    .metric-info {
      display: flex;
      flex-direction: column;
    }

    .metric-val {
      font-size: 15px;
      font-weight: 700;
      color: var(--ff-text-primary);
      line-height: 1.2;
    }

    .metric-label {
      font-size: 11px;
      color: var(--ff-text-tertiary);
    }

    .refresh-btn {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 36px;
      padding: 0 14px;
      border-radius: var(--r-md);
      border: 0.5px solid var(--ff-border);
      background: var(--ff-surface);
      color: var(--ff-text-primary);
      font-size: 12.5px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.15s;

      &:hover:not([disabled]) {
        border-color: var(--ff-accent);
        color: var(--ff-accent);
      }
      &[disabled] {
        opacity: 0.6;
        cursor: not-allowed;
      }
      .refresh-icon { font-size: 16px; width: 16px; height: 16px; }
    }

    // ── Dialog Tabs ──
    .dialog-tabs {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 24px 0;
      background: var(--ff-surface);
      border-bottom: 0.5px solid var(--ff-border);
    }

    .tab-btn {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      border: none;
      background: transparent;
      color: var(--ff-text-secondary);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      margin-bottom: -1px;
      transition: all 0.15s;

      mat-icon { font-size: 16px; width: 16px; height: 16px; }

      &:hover { color: var(--ff-text-primary); }

      &.active {
        color: var(--ff-accent);
        border-bottom-color: var(--ff-accent);
        font-weight: 600;
      }
    }

    .tab-badge {
      font-size: 10px;
      font-weight: 600;
      background: var(--ff-bg);
      border: 0.5px solid var(--ff-border);
      padding: 1px 6px;
      border-radius: 10px;
      color: var(--ff-text-secondary);
    }

    // ── Filter Bar ──
    .filter-bar {
      padding: 10px 24px;
      border-bottom: 0.5px solid var(--ff-border);
      background: var(--ff-surface);
    }

    .search-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      background: var(--ff-bg);
      border: 0.5px solid var(--ff-border);
      border-radius: var(--r-md);
      padding: 6px 12px;
      &:focus-within { border-color: var(--ff-accent-ring); }
    }

    .search-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
      color: var(--ff-text-tertiary);
    }

    .search-input {
      border: none;
      background: transparent;
      outline: none;
      font-size: 13px;
      color: var(--ff-text-primary);
      flex: 1;
      font-family: inherit;
      &::placeholder { color: var(--ff-text-tertiary); }
    }

    .clear-search {
      border: none;
      background: transparent;
      cursor: pointer;
      color: var(--ff-text-tertiary);
      display: flex;
      align-items: center;
      padding: 0;
      mat-icon { font-size: 14px; width: 14px; height: 14px; }
    }

    // ── Dialog Body ──
    .dialog-body {
      flex: 1;
      overflow-y: auto;
      padding: 16px 24px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-height: 320px;
    }

    .loading-state {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 40px;
      color: var(--ff-text-secondary);
      font-size: 13px;
      mat-icon { color: var(--ff-accent); }
    }

    .error-banner {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      background: #fef2f2;
      border: 0.5px solid #fecaca;
      border-radius: var(--r-md);
      color: #b91c1c;
      font-size: 12.5px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }

    .servers-list, .resources-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .server-card {
      border: 0.5px solid var(--ff-border);
      border-radius: var(--r-lg);
      background: var(--ff-surface);
      overflow: hidden;

      &--error {
        border-color: #fca5a5;
      }
    }

    .server-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      background: var(--ff-bg);
      cursor: pointer;
      user-select: none;
      transition: background 0.12s;

      &:hover { background: #f1f5f9; }
    }

    .server-main {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #94a3b8;

      &--connected {
        background: #22c55e;
        box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.2);
      }
      &--error {
        background: #ef4444;
        box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.2);
      }
    }

    .server-title-group {
      display: flex;
      flex-direction: column;
    }

    .server-name {
      font-size: 13.5px;
      font-weight: 600;
      color: var(--ff-text-primary);
    }

    .server-url {
      font-size: 11px;
      color: var(--ff-text-tertiary);
      font-family: monospace;
    }

    .server-meta {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .status-badge {
      font-size: 10px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 10px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      background: #f1f5f9;
      color: #64748b;

      &--connected {
        background: #dcfce7;
        color: #15803d;
      }
      &--error {
        background: #fee2e2;
        color: #b91c1c;
      }
    }

    .tool-count-badge, .resource-count-badge {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 11.5px;
      color: var(--ff-text-secondary);
      background: var(--ff-surface);
      border: 0.5px solid var(--ff-border);
      padding: 2px 8px;
      border-radius: var(--r-md);
      mat-icon { font-size: 13px; width: 13px; height: 13px; color: var(--ff-text-tertiary); }
    }

    .chevron-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: var(--ff-text-tertiary);
    }

    .server-error-detail {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      background: #fef2f2;
      color: #b91c1c;
      font-size: 12px;
      border-top: 0.5px solid #fecaca;
      mat-icon { font-size: 15px; width: 15px; height: 15px; }
    }

    .tools-wrapper {
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      background: var(--ff-surface);
    }

    .no-tools {
      padding: 12px;
      color: var(--ff-text-tertiary);
      font-size: 12px;
      font-style: italic;
    }

    .resource-group-block {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .tool-item, .resource-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 9px 12px;
      border-radius: var(--r-md);
      background: var(--ff-bg);
      border: 0.5px solid var(--ff-border);
      transition: all 0.12s;

      &:hover {
        border-color: var(--ff-accent-ring);
        background: #faf5ff;
      }
    }

    .tool-info, .resource-info {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .tool-name-row, .resource-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .tool-name, .resource-name {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ff-text-primary);
      font-family: monospace;
    }

    .tool-scope-tag, .resource-mime-tag {
      font-size: 9.5px;
      color: var(--ff-text-tertiary);
      background: var(--ff-surface);
      padding: 1px 5px;
      border-radius: 4px;
      border: 0.5px solid var(--ff-border);
    }

    .resource-uri-tag {
      font-size: 11px;
      color: var(--ff-accent);
      background: var(--ff-surface);
      border: 0.5px solid var(--ff-accent-ring);
      padding: 1px 6px;
      border-radius: 4px;
      font-family: monospace;
    }

    .tool-desc, .resource-desc {
      font-size: 11.5px;
      color: var(--ff-text-secondary);
      line-height: 1.4;
    }

    .resource-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .tool-use-btn, .inspect-btn {
      display: flex;
      align-items: center;
      gap: 4px;
      height: 28px;
      padding: 0 10px;
      border-radius: var(--r-md);
      border: 0.5px solid var(--ff-border);
      background: var(--ff-surface);
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      flex-shrink: 0;
      transition: all 0.12s;

      mat-icon { font-size: 14px; width: 14px; height: 14px; }
    }

    .tool-use-btn {
      color: var(--ff-accent);
      &:hover {
        background: var(--ff-accent);
        color: #fff;
        border-color: var(--ff-accent);
      }
    }

    .inspect-btn {
      color: #0284c7;
      &:hover, &.active {
        background: #0284c7;
        color: #fff;
        border-color: #0284c7;
      }
    }

    // ── Inline Inspected Drawer ──
    .resource-inline-drawer {
      margin: 2px 4px 8px 16px;
      border: 1px solid var(--ff-accent-ring);
      border-radius: var(--r-md);
      background: #0f172a;
      overflow: hidden;
      animation: fadeIn 0.15s ease-out;
    }

    .drawer-header-mini {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 12px;
      background: #1e293b;
      border-bottom: 0.5px solid #334155;
    }

    .drawer-title-mini {
      font-size: 11px;
      color: #94a3b8;
      code { color: #38bdf8; font-family: monospace; }
    }

    .drawer-close-btn {
      border: none;
      background: transparent;
      color: #94a3b8;
      cursor: pointer;
      display: flex;
      align-items: center;
      padding: 0;
      &:hover { color: #fff; }
      mat-icon { font-size: 14px; width: 14px; height: 14px; }
    }

    .resource-code {
      margin: 0;
      padding: 10px 14px;
      color: #38bdf8;
      font-family: 'JetBrains Mono', monospace;
      font-size: 11.5px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 220px;
      overflow-y: auto;
    }

    .inspect-loading {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 14px;
      color: #94a3b8;
      font-size: 12px;
      mat-icon { color: #38bdf8; }
    }

    .inspect-error {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 10px 14px;
      color: #f87171;
      font-size: 12px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }

    // ── AI Audit Logs ──
    .audit-tab {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .audit-header-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 0;
    }

    .audit-summary-label {
      font-size: 12px;
      color: var(--ff-text-secondary);
    }

    .audit-btn-group {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .audit-action-btn {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border: 0.5px solid var(--ff-accent-ring);
      border-radius: var(--r-md);
      background: var(--ff-accent-light);
      font-size: 11.5px;
      font-weight: 500;
      color: var(--ff-accent);
      cursor: pointer;
      transition: all 0.12s;

      &:hover:not(:disabled) {
        background: var(--ff-accent);
        color: #fff;
      }

      &:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }

      mat-icon { font-size: 14px; width: 14px; height: 14px; }
    }

    .audit-refresh-btn {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border: 0.5px solid var(--ff-border);
      border-radius: var(--r-md);
      background: var(--ff-surface);
      font-size: 11.5px;
      color: var(--ff-text-primary);
      cursor: pointer;
      &:hover { border-color: var(--ff-accent); color: var(--ff-accent); }
      mat-icon { font-size: 14px; width: 14px; height: 14px; }
    }

    .audit-table-wrapper {
      border: 0.5px solid var(--ff-border);
      border-radius: var(--r-md);
      overflow: hidden;
      background: var(--ff-surface);
    }

    .audit-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;

      th {
        background: var(--ff-bg);
        text-align: left;
        padding: 9px 12px;
        font-weight: 600;
        color: var(--ff-text-secondary);
        border-bottom: 0.5px solid var(--ff-border);
      }

      td {
        padding: 9px 12px;
        border-bottom: 0.5px solid var(--ff-border);
        color: var(--ff-text-primary);
      }
    }

    .audit-row {
      cursor: pointer;
      transition: background 0.1s;
      &:hover { background: var(--ff-bg); }
    }

    .status-pill {
      font-size: 9.5px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 4px;
      text-transform: uppercase;

      &--success { background: #dcfce7; color: #15803d; }
      &--failed { background: #fee2e2; color: #b91c1c; }
      &--anomaly { background: #fef3c7; color: #b45309; }
    }

    .audit-time {
      font-size: 11px;
      color: var(--ff-text-secondary);
    }

    .audit-server-badge {
      font-size: 11px;
      font-weight: 500;
      color: #0369a1;
      background: #e0f2fe;
      padding: 1px 6px;
      border-radius: 4px;
    }

    .audit-action-cell { max-width: 220px; }

    .audit-action-code {
      font-size: 11px;
      font-family: monospace;
      color: var(--ff-text-primary);
    }

    .audit-type-badge {
      font-size: 9.5px;
      font-weight: 600;
      padding: 1px 5px;
      border-radius: 4px;
      background: #f1f5f9;
      color: #64748b;

      &--resource {
        background: #fef3c7;
        color: #b45309;
      }

      &--monitor {
        background: #ede9fe;
        color: #6d28d9;
      }
    }

    .audit-latency {
      font-family: monospace;
      font-size: 11px;
      color: var(--ff-text-tertiary);
    }

    .audit-detail-row { background: #f8fafc; }

    .audit-detail-content {
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 11.5px;
    }

    .audit-detail-item {
      display: flex;
      align-items: center;
      gap: 6px;
      .detail-label { color: var(--ff-text-tertiary); }
      code { font-size: 11px; color: var(--ff-text-secondary); }
      &.error-text { color: #dc2626; font-weight: 500; }
    }

    .audit-pagination {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      padding: 10px 14px;
      background: var(--ff-bg);
      border-top: 0.5px solid var(--ff-border);
    }

    .page-btn {
      padding: 4px 10px;
      font-size: 11.5px;
      border: 0.5px solid var(--ff-border);
      border-radius: var(--r-md);
      background: var(--ff-surface);
      cursor: pointer;
      &:disabled { opacity: 0.5; cursor: not-allowed; }
    }

    .page-info {
      font-size: 11.5px;
      color: var(--ff-text-secondary);
    }

    .empty-results {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 30px;
      color: var(--ff-text-tertiary);
      font-size: 13px;
      mat-icon { font-size: 24px; width: 24px; height: 24px; }
    }

    // ── Footer ──
    .dialog-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 24px;
      border-top: 0.5px solid var(--ff-border);
      background: var(--ff-surface);
    }

    .footer-hint {
      font-size: 11.5px;
      color: var(--ff-text-tertiary);
      code {
        color: var(--ff-accent);
        background: var(--ff-bg);
        padding: 1px 4px;
        border-radius: 3px;
      }
    }

    .spin {
      animation: spin 1s linear infinite;
    }
    @keyframes spin {
      100% { transform: rotate(360deg); }
    }

    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(-4px); }
      to { opacity: 1; transform: translateY(0); }
    }
  `]
})
export class McpStatusDialogComponent implements OnInit {
  activeTab: McpDialogTab = 'tools';

  status: McpStatusResponse | null = null;
  loading = false;
  isRefreshing = false;
  errorMessage = '';
  searchQuery = '';
  expandedServers: Record<string, boolean> = {};

  // Live Resources
  resourcesMap: Record<string, McpResourceItem[]> = {};
  resourceEntries: { serverName: string; resources: McpResourceItem[] }[] = [];
  filteredResourceEntries: { serverName: string; resources: McpResourceItem[] }[] = [];
  loadingResources = false;
  inspectMap: Record<string, ResourceInspectState> = {};

  // AI Audit Logs
  auditPage: AuditLogPage | null = null;
  loadingAudit = false;
  expandedAuditIds: Record<string, boolean> = {};
  runningMonitor = false;

  constructor(
    private dialogRef: MatDialogRef<McpStatusDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: McpStatusDialogData,
    private aiService: AiService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {}

  goToSettings(): void {
    this.dialogRef.close();
    this.router.navigate(['/settings/mcp-servers']);
  }

  ngOnInit(): void {
    if (this.data?.initialStatus) {
      this.status = this.data.initialStatus;
      this.expandAll();
    } else {
      this.loadStatus();
    }
    this.loadResources();
  }

  get canRefresh(): boolean {
    return this.authService.isAdmin;
  }

  setActiveTab(tab: McpDialogTab): void {
    this.activeTab = tab;
    if (tab === 'resources' && Object.keys(this.resourcesMap).length === 0) {
      this.loadResources();
    } else if (tab === 'audit' && !this.auditPage) {
      this.loadAuditLogs(0);
    }
    this.cdr.markForCheck();
  }

  loadStatus(): void {
    this.loading = true;
    this.errorMessage = '';
    this.aiService.getMcpStatus().subscribe({
      next: (res) => {
        this.status = res;
        this.loading = false;
        this.expandAll();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err?.message || 'Failed to load MCP status.';
        this.cdr.markForCheck();
      }
    });
  }

  loadResources(): void {
    this.loadingResources = true;
    this.aiService.getResources().subscribe({
      next: (res) => {
        this.resourcesMap = res?.resources || {};
        this.resourceEntries = Object.entries(this.resourcesMap).map(([serverName, resources]) => ({
          serverName,
          resources
        }));
        this.applyResourceFilter();
        this.loadingResources = false;
        // Expand resource servers by default
        Object.keys(this.resourcesMap).forEach(s => {
          this.expandedServers['res_' + s] = true;
        });
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingResources = false;
        this.cdr.markForCheck();
      }
    });
  }

  loadAuditLogs(page: number = 0): void {
    this.loadingAudit = true;
    this.aiService.getAuditLogs(page, 20).subscribe({
      next: (res) => {
        this.auditPage = res;
        this.loadingAudit = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingAudit = false;
        this.cdr.markForCheck();
      }
    });
  }

  triggerProactiveMonitor(): void {
    this.runningMonitor = true;
    this.aiService.triggerHealthMonitor().subscribe({
      next: (report) => {
        console.log('[MCP Dialog] Proactive Monitor Run Result:', report);
        this.runningMonitor = false;
        this.loadAuditLogs(0);
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('[MCP Dialog] Proactive Monitor Run Failed:', err);
        this.runningMonitor = false;
        this.cdr.markForCheck();
      }
    });
  }

  refreshAll(): void {
    this.isRefreshing = true;
    this.errorMessage = '';
    this.aiService.refreshMcp().subscribe({
      next: (res) => {
        this.status = res;
        this.isRefreshing = false;
        this.loadResources();
        if (this.activeTab === 'audit') {
          this.loadAuditLogs(0);
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isRefreshing = false;
        this.errorMessage = 'Reconnection failed: ' + (err?.error?.message || err?.message || 'Server error');
        this.cdr.markForCheck();
      }
    });
  }

  expandAll(): void {
    if (this.status?.servers) {
      this.status.servers.forEach(s => {
        this.expandedServers[s.name] = true;
      });
    }
  }

  toggleServer(name: string): void {
    this.expandedServers[name] = !this.expandedServers[name];
  }

  isExpanded(name: string): boolean {
    return !!this.expandedServers[name];
  }

  formatServerName(name: string): string {
    return name
      .replace(/-/g, ' ')
      .replace(/\b\w/g, l => l.toUpperCase());
  }

  onSearchChange(): void {
    this.applyResourceFilter();
    this.cdr.markForCheck();
  }

  applyResourceFilter(): void {
    const query = this.searchQuery.trim().toLowerCase();
    if (!query) {
      this.filteredResourceEntries = this.resourceEntries;
      return;
    }

    this.filteredResourceEntries = this.resourceEntries
      .map(entry => {
        const serverMatch = entry.serverName.toLowerCase().includes(query);
        const matchingResources = entry.resources.filter(r =>
          r.name?.toLowerCase().includes(query) ||
          r.uri?.toLowerCase().includes(query) ||
          r.description?.toLowerCase().includes(query)
        );
        if (serverMatch) return entry;
        if (matchingResources.length > 0) {
          return { serverName: entry.serverName, resources: matchingResources };
        }
        return null;
      })
      .filter((e): e is { serverName: string; resources: McpResourceItem[] } => e !== null);
  }

  get totalResourcesCount(): number {
    return Object.values(this.resourcesMap).reduce((acc, list) => acc + (list?.length || 0), 0);
  }

  get serverResourceEntries(): { serverName: string; resources: McpResourceItem[] }[] {
    return this.resourceEntries;
  }

  trackByServer(index: number, item: { serverName: string; resources: McpResourceItem[] }): string {
    return item.serverName;
  }

  trackByResource(index: number, res: McpResourceItem): string {
    return res.uri;
  }

  get filteredServers(): McpServerStatus[] {
    if (!this.status?.servers) return [];
    const query = this.searchQuery.trim().toLowerCase();
    if (!query) return this.status.servers;

    return this.status.servers
      .map(server => {
        const serverMatch = server.name.toLowerCase().includes(query) ||
                            server.url.toLowerCase().includes(query);
        const matchingTools = (server.tools || []).filter(t =>
          t.name.toLowerCase().includes(query) ||
          (t.description && t.description.toLowerCase().includes(query))
        );

        if (serverMatch) return server;
        if (matchingTools.length > 0) {
          return { ...server, tools: matchingTools };
        }
        return null;
      })
      .filter((s): s is McpServerStatus => s !== null);
  }

  // ── Inline Live Inspection ──
  isResourceInspected(uri: string): boolean {
    return !!this.inspectMap[uri];
  }

  toggleInspect(serverName: string, resource: McpResourceItem, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    console.log('[MCP Dialog] Inspect button clicked:', serverName, resource.uri);

    if (this.inspectMap[resource.uri]) {
      // Toggle off
      delete this.inspectMap[resource.uri];
      this.cdr.markForCheck();
      return;
    }

    // Toggle on & fetch
    this.inspectMap[resource.uri] = { loading: true, content: '' };
    this.cdr.markForCheck();

    this.aiService.readResource(serverName, resource.uri).subscribe({
      next: (res) => {
        console.log('[MCP Dialog] readResource response received:', res);
        let formatted = res.content || '(Empty content)';
        try {
          const parsed = JSON.parse(res.content);
          formatted = JSON.stringify(parsed, null, 2);
        } catch {}
        this.inspectMap[resource.uri] = { loading: false, content: formatted };
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('[MCP Dialog] readResource failed:', err);
        const errorMsg = 'Failed to read resource: ' + (err?.error?.message || err?.message || 'Server error');
        this.inspectMap[resource.uri] = { loading: false, content: '', error: errorMsg };
        this.cdr.markForCheck();
      }
    });
  }

  askAiAboutResource(serverName: string, resource: McpResourceItem, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    console.log('[MCP Dialog] Ask AI button clicked:', serverName, resource.uri);
    const prompt = `Please inspect and summarize the live context from resource ${resource.uri} in ${serverName}.`;
    this.dialogRef.close(prompt);
  }

  useTool(tool: McpToolSummary, serverName: string, event?: Event): void {
    if (event) {
      event.stopPropagation();
      event.preventDefault();
    }
    let samplePrompt = `Use the ${tool.name} tool from ${serverName}`;
    if (tool.name.toLowerCase().includes('search')) {
      samplePrompt = `Search for items using ${tool.name}`;
    } else if (tool.name.toLowerCase().includes('user')) {
      samplePrompt = `Show all users in the workspace`;
    } else if (tool.name.toLowerCase().includes('notification')) {
      samplePrompt = `Show my recent notifications`;
    } else if (tool.name.toLowerCase().includes('form')) {
      samplePrompt = `List all forms in the workspace`;
    } else if (tool.name.toLowerCase().includes('space')) {
      samplePrompt = `List all spaces in the workspace`;
    } else if (tool.name.toLowerCase().includes('url')) {
      samplePrompt = `Show URL shortener statistics`;
    }
    this.dialogRef.close(samplePrompt);
  }

  toggleAuditDetail(id: string): void {
    this.expandedAuditIds[id] = !this.expandedAuditIds[id];
  }

  close(): void {
    this.dialogRef.close();
  }
}

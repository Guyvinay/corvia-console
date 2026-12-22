import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';

import { McpServerService } from '../services/mcp-server.service';
import { McpServerRegistration } from '../settings.models';
import { McpServerDialogComponent } from './mcp-server-dialog/mcp-server-dialog.component';
import { McpToolsViewDialogComponent } from './mcp-tools-view-dialog/mcp-tools-view-dialog.component';

type StatusFilter = 'ALL' | 'CONNECTED' | 'DISABLED' | 'ERROR';

@Component({
  selector: 'app-mcp-servers',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatSlideToggleModule,
    MatTooltipModule,
    MatDialogModule,
  ],
  templateUrl: './mcp-servers.component.html',
  styleUrls: ['./mcp-servers.component.scss'],
})
export class McpServersComponent implements OnInit {
  servers: McpServerRegistration[] = [];
  loading = false;
  searchQuery = '';
  statusFilter: StatusFilter = 'ALL';
  syncingServerId: string | null = null;
  testingServerId: string | null = null;

  constructor(
    private mcpService: McpServerService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.loadServers();
  }

  loadServers(): void {
    this.loading = true;
    this.mcpService.getAllServers().subscribe({
      next: data => {
        this.servers = data || [];
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.snackBar.open('Failed to load MCP servers: ' + (err.error?.message || err.message), 'Dismiss', {
          duration: 5000,
        });
      },
    });
  }

  get connectedCount(): number {
    return this.servers.filter(s => s.status === 'CONNECTED').length;
  }

  get totalToolsCount(): number {
    return this.servers.reduce((sum, s) => sum + (s.toolCount || 0), 0);
  }

  get totalResourcesCount(): number {
    return this.servers.reduce((sum, s) => sum + (s.resourceCount || 0), 0);
  }

  get filteredServers(): McpServerRegistration[] {
    let list = this.servers;

    if (this.statusFilter !== 'ALL') {
      list = list.filter(s => s.status === this.statusFilter);
    }

    if (this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase().trim();
      list = list.filter(
        s =>
          s.name.toLowerCase().includes(q) ||
          s.serverKey.toLowerCase().includes(q) ||
          (s.baseUrl && s.baseUrl.toLowerCase().includes(q)) ||
          (s.description && s.description.toLowerCase().includes(q))
      );
    }

    return list;
  }

  openAddDialog(): void {
    const ref = this.dialog.open(McpServerDialogComponent, {
      width: '660px',
      data: { server: null },
      disableClose: true,
    });

    ref.afterClosed().subscribe(result => {
      if (result) {
        this.loadServers();
      }
    });
  }

  openEditDialog(server: McpServerRegistration): void {
    const ref = this.dialog.open(McpServerDialogComponent, {
      width: '660px',
      data: { server },
      disableClose: true,
    });

    ref.afterClosed().subscribe(result => {
      if (result) {
        this.loadServers();
      }
    });
  }

  openToolsDialog(server: McpServerRegistration): void {
    this.dialog.open(McpToolsViewDialogComponent, {
      width: '620px',
      data: { server },
    });
  }

  onToggle(server: McpServerRegistration, event: Event): void {
    event.stopPropagation();
    const original = server.enabled;
    server.enabled = !original;

    this.mcpService.toggleServer(server.id).subscribe({
      next: updated => {
        Object.assign(server, updated);
        this.snackBar.open(
          `Server "${server.name}" ${server.enabled ? 'enabled & connected' : 'disabled'}`,
          'OK',
          { duration: 2500 }
        );
      },
      error: err => {
        server.enabled = original;
        this.snackBar.open('Failed to toggle server: ' + (err.error?.message || err.message), 'Dismiss', {
          duration: 4000,
        });
      },
    });
  }

  syncServer(server: McpServerRegistration): void {
    this.syncingServerId = server.id;
    this.mcpService.syncServer(server.id).subscribe({
      next: updated => {
        this.syncingServerId = null;
        Object.assign(server, updated);
        this.snackBar.open(
          `Synced "${server.name}": Discovered ${server.toolCount} tools`,
          'OK',
          { duration: 3000 }
        );
      },
      error: err => {
        this.syncingServerId = null;
        this.snackBar.open('Sync failed: ' + (err.error?.message || err.message), 'Dismiss', {
          duration: 4000,
        });
      },
    });
  }

  testServerConnection(server: McpServerRegistration): void {
    this.testingServerId = server.id;
    this.mcpService
      .testConnection({
        baseUrl: server.baseUrl,
        mcpEndpoint: server.mcpEndpoint,
        requiresAuth: server.requiresAuth,
      })
      .subscribe({
        next: res => {
          this.testingServerId = null;
          if (res.success) {
            this.snackBar.open(
              `Reachability Verified (${res.latencyMs} ms): ${res.toolCount} tools available`,
              'OK',
              { duration: 3500 }
            );
          } else {
            this.snackBar.open('Connection test failed: ' + res.message, 'Dismiss', {
              duration: 5000,
            });
          }
        },
        error: err => {
          this.testingServerId = null;
          this.snackBar.open('Connection error: ' + (err.error?.message || err.message), 'Dismiss', {
            duration: 5000,
          });
        },
      });
  }

  deleteServer(server: McpServerRegistration): void {
    const confirmed = confirm(
      `Are you sure you want to delete MCP server "${server.name}" (${server.serverKey})?\n\nIts tools and resources will be immediately disconnected from the AI agent.`
    );
    if (!confirmed) return;

    this.mcpService.deleteServer(server.id).subscribe({
      next: () => {
        this.servers = this.servers.filter(s => s.id !== server.id);
        this.snackBar.open(`Server "${server.name}" deleted`, 'OK', { duration: 3000 });
      },
      error: err => {
        this.snackBar.open('Failed to delete server: ' + (err.error?.message || err.message), 'Dismiss', {
          duration: 4000,
        });
      },
    });
  }

  copyUrl(url: string, event: Event): void {
    event.stopPropagation();
    navigator.clipboard.writeText(url).then(() => {
      this.snackBar.open('URL copied to clipboard', 'OK', { duration: 2000 });
    });
  }
}

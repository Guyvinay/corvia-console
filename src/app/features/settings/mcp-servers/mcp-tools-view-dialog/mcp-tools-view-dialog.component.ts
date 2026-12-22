import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { McpServerRegistration, McpToolSummary } from '../../settings.models';

export interface McpToolsViewDialogData {
  server: McpServerRegistration;
}

@Component({
  selector: 'app-mcp-tools-view-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatDialogModule, MatIconModule, MatButtonModule, MatTooltipModule],
  templateUrl: './mcp-tools-view-dialog.component.html',
  styleUrls: ['./mcp-tools-view-dialog.component.scss'],
})
export class McpToolsViewDialogComponent implements OnInit {
  server: McpServerRegistration;
  tools: McpToolSummary[] = [];
  searchQuery = '';

  constructor(
    public dialogRef: MatDialogRef<McpToolsViewDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: McpToolsViewDialogData
  ) {
    this.server = data.server;
    this.tools = data.server.discoveredTools || [];
  }

  ngOnInit(): void {}

  get filteredTools(): McpToolSummary[] {
    if (!this.searchQuery.trim()) {
      return this.tools;
    }
    const q = this.searchQuery.toLowerCase();
    return this.tools.filter(
      t => t.name.toLowerCase().includes(q) || (t.description && t.description.toLowerCase().includes(q))
    );
  }

  close(): void {
    this.dialogRef.close();
  }
}

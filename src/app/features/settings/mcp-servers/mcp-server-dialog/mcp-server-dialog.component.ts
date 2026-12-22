import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';

import { McpServerService } from '../../services/mcp-server.service';
import {
  McpServerRegistration,
  CreateMcpServerRequest,
  UpdateMcpServerRequest,
  TestConnectionResponse
} from '../../settings.models';

export interface McpServerDialogData {
  server: McpServerRegistration | null;
}

@Component({
  selector: 'app-mcp-server-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatSlideToggleModule,
    MatTooltipModule,
  ],
  templateUrl: './mcp-server-dialog.component.html',
  styleUrls: ['./mcp-server-dialog.component.scss'],
})
export class McpServerDialogComponent implements OnInit {
  isEdit = false;
  form!: FormGroup;
  saving = false;
  testing = false;
  testResult: TestConnectionResponse | null = null;
  testError: string | null = null;
  toolsExpanded = false;

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<McpServerDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: McpServerDialogData,
    private mcpService: McpServerService,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    const s = this.data.server;
    this.isEdit = !!s;

    this.form = this.fb.group({
      serverKey: [
        { value: s?.serverKey || '', disabled: this.isEdit },
        [Validators.required, Validators.maxLength(100), Validators.pattern('^[a-z0-9-_]+$')]
      ],
      name: [s?.name || '', [Validators.required, Validators.maxLength(150)]],
      baseUrl: [s?.baseUrl || '', [Validators.required, Validators.maxLength(500)]],
      mcpEndpoint: [s?.mcpEndpoint || '/mcp/sse', [Validators.maxLength(200)]],
      requiresAuth: [s !== null && s !== undefined ? s.requiresAuth : true],
      enabled: [s !== null && s !== undefined ? s.enabled : true],
      description: [s?.description || '', [Validators.maxLength(1000)]],
    });
  }

  get f() {
    return this.form.controls;
  }

  get fullPreviewUrl(): string {
    const base = (this.form.get('baseUrl')?.value || '').trim().replace(/\/+$/, '');
    let endpoint = (this.form.get('mcpEndpoint')?.value || '').trim();
    if (!endpoint) endpoint = '/mcp/sse';
    if (!endpoint.startsWith('/')) endpoint = '/' + endpoint;
    return base ? base + endpoint : 'http://host:port/service/mcp/sse';
  }

  testConnection(): void {
    const baseUrl = this.form.get('baseUrl')?.value?.trim();
    if (!baseUrl) {
      this.snackBar.open('Please enter a Base URL before testing connection', 'Dismiss', { duration: 3500 });
      this.form.get('baseUrl')?.markAsTouched();
      return;
    }

    const mcpEndpoint = this.form.get('mcpEndpoint')?.value?.trim();
    const requiresAuth = this.form.get('requiresAuth')?.value;

    this.testing = true;
    this.testResult = null;
    this.testError = null;

    this.mcpService.testConnection({ baseUrl, mcpEndpoint, requiresAuth }).subscribe({
      next: res => {
        this.testing = false;
        this.testResult = res;
        if (!res.success) {
          this.testError = res.message;
        }
      },
      error: err => {
        this.testing = false;
        this.testError = err.error?.message || err.message || 'Failed to connect to MCP server';
      }
    });
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving = true;
    const raw = this.form.getRawValue();

    if (this.isEdit && this.data.server) {
      const updateReq: UpdateMcpServerRequest = {
        name: raw.name.trim(),
        baseUrl: raw.baseUrl.trim(),
        mcpEndpoint: raw.mcpEndpoint?.trim() || '/mcp/sse',
        enabled: raw.enabled,
        requiresAuth: raw.requiresAuth,
        description: raw.description?.trim(),
      };

      this.mcpService.updateServer(this.data.server.id, updateReq).subscribe({
        next: updated => {
          this.saving = false;
          this.snackBar.open(`MCP server "${updated.name}" updated successfully`, 'OK', { duration: 3000 });
          this.dialogRef.close(updated);
        },
        error: err => {
          this.saving = false;
          const msg = err.error?.message || err.message || 'Failed to update MCP server';
          this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
        }
      });
    } else {
      const createReq: CreateMcpServerRequest = {
        serverKey: raw.serverKey.trim().toLowerCase(),
        name: raw.name.trim(),
        baseUrl: raw.baseUrl.trim(),
        mcpEndpoint: raw.mcpEndpoint?.trim() || '/mcp/sse',
        transportType: 'SSE',
        enabled: raw.enabled,
        requiresAuth: raw.requiresAuth,
        description: raw.description?.trim(),
      };

      this.mcpService.createServer(createReq).subscribe({
        next: created => {
          this.saving = false;
          this.snackBar.open(`MCP server "${created.name}" registered successfully`, 'OK', { duration: 3000 });
          this.dialogRef.close(created);
        },
        error: err => {
          this.saving = false;
          const msg = err.error?.message || err.message || 'Failed to register MCP server';
          this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
        }
      });
    }
  }

  close(): void {
    this.dialogRef.close();
  }
}

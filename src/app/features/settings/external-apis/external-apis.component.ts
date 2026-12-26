import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ExternalToolsService } from './services/external-tools.service';
import {
  CandidateToolDto,
  ExternalToolConnectionDto,
  ExternalToolDto,
  OpenApiPreviewResponse,
  ToolAuthConfig,
  ToolAuthMode,
  ToolRiskLevel,
  ToolTestResponse,
} from './models/external-tool.models';

@Component({
  selector: 'app-external-apis',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatTooltipModule, MatSnackBarModule],
  templateUrl: './external-apis.component.html',
  styleUrls: ['./external-apis.component.scss'],
})
export class ExternalApisComponent implements OnInit {
  connections: ExternalToolConnectionDto[] = [];
  loading = true;
  expandedConnId: string | null = null;

  // Connect API Modal
  showConnectModal = false;
  connectMode: 'OPENAPI' | 'CUSTOM_HTTP' = 'OPENAPI';
  connName = '';
  connBaseUrl = '';
  connDescription = '';
  connAuthMode: ToolAuthMode = 'PASS_THROUGH';
  authConfig: ToolAuthConfig = { headerName: 'X-API-Key' };
  connTimeoutMs = 10000;
  savingConnection = false;

  // OpenAPI Import state
  specInputMode: 'URL' | 'PASTE' = 'URL';
  specUrl = '';
  specContent = '';
  previewLoading = false;
  preview: OpenApiPreviewResponse | null = null;
  candidateSearch = '';

  // Manual Custom HTTP Tool state
  customTool = {
    toolName: '',
    description: '',
    httpMethod: 'GET',
    pathTemplate: '/orders/{orderId}',
    riskLevel: 'READ' as ToolRiskLevel,
    allowPublicInvoke: false,
    inputSchema: '{\n  "type": "object",\n  "properties": {\n    "orderId": { "type": "string", "description": "Order ID" }\n  },\n  "required": ["orderId"]\n}',
  };

  // Add Tool to existing connection modal
  addToolTargetConn: ExternalToolConnectionDto | null = null;

  // Edit Connection modal (edit baseUrl, name, auth mode, timeout, etc.)
  editingConn: ExternalToolConnectionDto | null = null;
  editConnForm = {
    name: '',
    baseUrl: '',
    description: '',
    authMode: 'PASS_THROUGH' as ToolAuthMode,
    authConfig: { headerName: 'X-API-Key' } as ToolAuthConfig,
    timeoutMs: 10000,
    maxResponseBytes: 16384,
  };
  savingEditConn = false;

  // Live Tool Test Modal
  testingTool: ExternalToolDto | null = null;
  testArgsJson = '{}';
  testUserToken = '';
  testRunning = false;
  testResult: ToolTestResponse | null = null;

  constructor(
    private externalToolsService: ExternalToolsService,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.loadConnections();
  }

  loadConnections(): void {
    this.loading = true;
    this.externalToolsService.listConnections().subscribe({
      next: (list) => {
        this.connections = list;
        if (!this.expandedConnId && list.length > 0) {
          this.expandedConnId = list[0].id;
        }
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.snackBar.open(err?.error?.message || 'Failed to load external APIs', 'Close', { duration: 3000 });
      },
    });
  }

  get totalTools(): number {
    return this.connections.reduce((s, c) => s + (c.toolCount || 0), 0);
  }

  get activeTools(): number {
    return this.connections.reduce((s, c) => s + (c.activeToolCount || 0), 0);
  }

  get publicOptInTools(): number {
    return this.connections.reduce((s, c) => s + c.tools.filter(t => t.allowPublicInvoke).length, 0);
  }

  get readTools(): number {
    return this.connections.reduce((s, c) => s + c.tools.filter(t => t.riskLevel === 'READ').length, 0);
  }

  get filteredCandidates(): CandidateToolDto[] {
    if (!this.preview) return [];
    const q = this.candidateSearch.trim().toLowerCase();
    if (!q) return this.preview.tools;
    return this.preview.tools.filter(t =>
      t.toolName.toLowerCase().includes(q)
      || t.pathTemplate.toLowerCase().includes(q)
      || t.description.toLowerCase().includes(q)
      || (t.tag || '').toLowerCase().includes(q)
    );
  }

  get selectedCandidateCount(): number {
    return this.preview ? this.preview.tools.filter(t => t.selected).length : 0;
  }

  toggleExpand(id: string): void {
    this.expandedConnId = this.expandedConnId === id ? null : id;
  }

  openConnectModal(mode: 'OPENAPI' | 'CUSTOM_HTTP'): void {
    this.connectMode = mode;
    this.showConnectModal = true;
    this.connName = '';
    this.connBaseUrl = '';
    this.connDescription = '';
    this.connAuthMode = 'PASS_THROUGH';
    this.authConfig = { headerName: 'X-API-Key' };
    this.connTimeoutMs = 10000;
    this.specUrl = '';
    this.specContent = '';
    this.preview = null;
    this.candidateSearch = '';
    this.resetCustomTool();
  }

  closeConnectModal(): void {
    this.showConnectModal = false;
  }

  onSpecFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      this.specContent = String(reader.result || '');
      this.specInputMode = 'PASTE';
    };
    reader.readAsText(file);
  }

  runOpenApiPreview(): void {
    if (this.specInputMode === 'URL' && !this.specUrl.trim()) {
      this.snackBar.open('Please enter an OpenAPI/Swagger URL', 'Close', { duration: 2500 });
      return;
    }
    if (this.specInputMode === 'PASTE' && !this.specContent.trim()) {
      this.snackBar.open('Please paste or upload an OpenAPI JSON/YAML spec', 'Close', { duration: 2500 });
      return;
    }
    this.previewLoading = true;
    this.preview = null;
    this.externalToolsService.previewOpenApi({
      specUrl: this.specInputMode === 'URL' ? this.specUrl.trim() : undefined,
      specContent: this.specInputMode === 'PASTE' ? this.specContent.trim() : undefined,
      connectionKey: this.connName.trim() || undefined,
    }).subscribe({
      next: (res) => {
        this.previewLoading = false;
        res.tools.forEach(t => {
          t.selected = t.riskLevel === 'READ'; // Safe default: pre-check only READ endpoints
          t.allowPublicInvoke = false;
        });
        this.preview = res;
        if (!this.connName.trim() && res.title) this.connName = res.title;
        if (!this.connBaseUrl.trim() && res.detectedBaseUrl) this.connBaseUrl = res.detectedBaseUrl;
      },
      error: (err) => {
        this.previewLoading = false;
        this.snackBar.open(err?.error?.message || 'Failed to parse OpenAPI spec', 'Close', { duration: 4000 });
      },
    });
  }

  selectCandidates(mode: 'ALL' | 'READ' | 'NONE'): void {
    if (!this.preview) return;
    this.preview.tools.forEach(t => {
      if (mode === 'ALL') t.selected = true;
      else if (mode === 'NONE') t.selected = false;
      else t.selected = t.riskLevel === 'READ';
    });
  }

  saveNewConnection(): void {
    if (!this.connName.trim() || !this.connBaseUrl.trim()) {
      this.snackBar.open('Name and Base URL are required', 'Close', { duration: 2500 });
      return;
    }
    if (this.connectMode === 'OPENAPI' && (!this.preview || this.selectedCandidateCount === 0)) {
      this.snackBar.open('Preview the OpenAPI spec and select at least 1 endpoint', 'Close', { duration: 3000 });
      return;
    }
    if (this.connectMode === 'CUSTOM_HTTP' && (!this.customTool.toolName.trim() || !this.customTool.description.trim())) {
      this.snackBar.open('Tool name and description are required', 'Close', { duration: 3000 });
      return;
    }

    this.savingConnection = true;
    this.externalToolsService.createConnection({
      name: this.connName.trim(),
      description: this.connDescription.trim() || undefined,
      sourceType: this.connectMode,
      baseUrl: this.connBaseUrl.trim(),
      specUrl: this.connectMode === 'OPENAPI' && this.specUrl.trim() ? this.specUrl.trim() : undefined,
      authMode: this.connAuthMode,
      authConfig: this.shouldSendAuthConfig() ? this.authConfig : undefined,
      timeoutMs: this.connTimeoutMs || 10000,
    }).subscribe({
      next: (created) => {
        if (this.connectMode === 'OPENAPI' && this.preview) {
          const selected = this.preview.tools
            .filter(t => t.selected)
            .map(t => ({
              toolName: t.toolName,
              displayName: t.displayName,
              description: t.description,
              httpMethod: t.httpMethod,
              pathTemplate: t.pathTemplate,
              inputSchema: t.inputSchema,
              parameterLocations: t.parameterLocations,
              riskLevel: t.riskLevel,
              allowPublicInvoke: !!t.allowPublicInvoke && t.riskLevel === 'READ',
              enabled: true,
            }));
          this.externalToolsService.importTools(created.id, selected).subscribe({
            next: () => {
              this.savingConnection = false;
              this.showConnectModal = false;
              this.expandedConnId = created.id;
              this.snackBar.open(`Connected "${created.name}" with ${selected.length} tools!`, 'OK', { duration: 3000 });
              this.loadConnections();
            },
            error: (err) => {
              this.savingConnection = false;
              this.snackBar.open(err?.error?.message || 'Connection saved, but tool import failed', 'Close', { duration: 4000 });
              this.loadConnections();
            },
          });
        } else {
          this.externalToolsService.addTool(created.id, {
            ...this.customTool,
            allowPublicInvoke: this.customTool.allowPublicInvoke && this.customTool.riskLevel === 'READ',
            enabled: true,
          }).subscribe({
            next: () => {
              this.savingConnection = false;
              this.showConnectModal = false;
              this.expandedConnId = created.id;
              this.snackBar.open(`Created "${created.name}" tool!`, 'OK', { duration: 3000 });
              this.loadConnections();
            },
            error: (err) => {
              this.savingConnection = false;
              this.snackBar.open(err?.error?.message || 'Failed to save custom tool', 'Close', { duration: 4000 });
              this.loadConnections();
            },
          });
        }
      },
      error: (err) => {
        this.savingConnection = false;
        this.snackBar.open(err?.error?.message || 'Failed to create connection', 'Close', { duration: 4000 });
      },
    });
  }

  toggleConnection(event: Event, conn: ExternalToolConnectionDto): void {
    event.stopPropagation();
    this.externalToolsService.toggleConnection(conn.id).subscribe({
      next: (updated) => {
        this.connections = this.connections.map(c => (c.id === updated.id ? updated : c));
      },
      error: () => this.snackBar.open('Failed to toggle connection', 'Close', { duration: 2500 }),
    });
  }

  deleteConnection(event: Event, conn: ExternalToolConnectionDto): void {
    event.stopPropagation();
    if (!confirm(`Delete connection "${conn.name}" and all ${conn.toolCount} tools under it?`)) return;
    this.externalToolsService.deleteConnection(conn.id).subscribe({
      next: () => {
        this.connections = this.connections.filter(c => c.id !== conn.id);
        this.snackBar.open(`Deleted ${conn.name}`, 'OK', { duration: 2500 });
      },
      error: () => this.snackBar.open('Failed to delete connection', 'Close', { duration: 2500 }),
    });
  }

  toggleTool(conn: ExternalToolConnectionDto, tool: ExternalToolDto): void {
    this.externalToolsService.toggleTool(tool.id).subscribe({
      next: (updated) => {
        tool.enabled = updated.enabled;
        conn.activeToolCount = conn.tools.filter(t => t.enabled).length;
      },
      error: () => this.snackBar.open('Failed to toggle tool', 'Close', { duration: 2500 }),
    });
  }

  toggleToolPublic(tool: ExternalToolDto): void {
    if (tool.riskLevel !== 'READ') return;
    this.externalToolsService.updateTool(tool.id, { allowPublicInvoke: !tool.allowPublicInvoke }).subscribe({
      next: (updated) => {
        tool.allowPublicInvoke = updated.allowPublicInvoke;
        this.snackBar.open(
          updated.allowPublicInvoke
            ? `${tool.toolName} enabled for public widgets`
            : `${tool.toolName} restricted to authenticated callers`,
          'OK',
          { duration: 2200 }
        );
      },
      error: () => this.snackBar.open('Failed to update public flag', 'Close', { duration: 2500 }),
    });
  }

  changeToolRisk(tool: ExternalToolDto, newRisk: ToolRiskLevel): void {
    this.externalToolsService.updateTool(tool.id, {
      riskLevel: newRisk,
      allowPublicInvoke: newRisk === 'READ' ? tool.allowPublicInvoke : false,
    }).subscribe({
      next: (updated) => {
        tool.riskLevel = updated.riskLevel;
        tool.allowPublicInvoke = updated.allowPublicInvoke;
      },
      error: () => this.snackBar.open('Failed to update risk level', 'Close', { duration: 2500 }),
    });
  }

  deleteTool(conn: ExternalToolConnectionDto, tool: ExternalToolDto): void {
    if (!confirm(`Delete tool "${tool.toolName}"?`)) return;
    this.externalToolsService.deleteTool(tool.id).subscribe({
      next: () => {
        conn.tools = conn.tools.filter(t => t.id !== tool.id);
        conn.toolCount = conn.tools.length;
        conn.activeToolCount = conn.tools.filter(t => t.enabled).length;
      },
      error: () => this.snackBar.open('Failed to delete tool', 'Close', { duration: 2500 }),
    });
  }

  openEditConnection(event: Event, conn: ExternalToolConnectionDto): void {
    event.stopPropagation();
    this.editingConn = conn;
    this.editConnForm = {
      name: conn.name,
      baseUrl: conn.baseUrl,
      description: conn.description || '',
      authMode: (conn.authMode as ToolAuthMode) || 'PASS_THROUGH',
      authConfig: { headerName: 'X-API-Key' },
      timeoutMs: conn.timeoutMs || 10000,
      maxResponseBytes: conn.maxResponseBytes || 16384,
    };
  }

  saveEditConnection(): void {
    if (!this.editingConn) return;
    if (!this.editConnForm.name.trim() || !this.editConnForm.baseUrl.trim()) {
      this.snackBar.open('Name and Base URL are required', 'Close', { duration: 2500 });
      return;
    }
    const mode = this.editConnForm.authMode;
    const hasNewSecret =
      (mode === 'API_KEY' && !!this.editConnForm.authConfig.apiKey?.trim())
      || (mode === 'BEARER_STATIC' && !!this.editConnForm.authConfig.bearerToken?.trim())
      || (mode === 'OAUTH2_CLIENT_CREDENTIALS' && !!this.editConnForm.authConfig.clientSecret?.trim());

    this.savingEditConn = true;
    this.externalToolsService.updateConnection(this.editingConn.id, {
      name: this.editConnForm.name.trim(),
      baseUrl: this.editConnForm.baseUrl.trim().replace(/\/+$/, ''),
      description: this.editConnForm.description.trim() || undefined,
      authMode: mode,
      authConfig: hasNewSecret ? this.editConnForm.authConfig : undefined,
      timeoutMs: this.editConnForm.timeoutMs || 10000,
      maxResponseBytes: this.editConnForm.maxResponseBytes || 16384,
    }).subscribe({
      next: (updated) => {
        this.savingEditConn = false;
        this.connections = this.connections.map(c => (c.id === updated.id ? updated : c));
        this.editingConn = null;
        this.snackBar.open(`Updated "${updated.name}" (${updated.baseUrl})`, 'OK', { duration: 2800 });
      },
      error: (err) => {
        this.savingEditConn = false;
        this.snackBar.open(err?.error?.message || 'Failed to update connection', 'Close', { duration: 3500 });
      },
    });
  }

  // Add single tool to existing connection
  openAddTool(event: Event, conn: ExternalToolConnectionDto): void {
    event.stopPropagation();
    this.addToolTargetConn = conn;
    this.resetCustomTool();
  }

  saveToolToExisting(): void {
    if (!this.addToolTargetConn || !this.customTool.toolName.trim() || !this.customTool.description.trim()) {
      this.snackBar.open('Tool name and description are required', 'Close', { duration: 2500 });
      return;
    }
    const conn = this.addToolTargetConn;
    this.externalToolsService.addTool(conn.id, {
      ...this.customTool,
      allowPublicInvoke: this.customTool.allowPublicInvoke && this.customTool.riskLevel === 'READ',
      enabled: true,
    }).subscribe({
      next: (created) => {
        conn.tools = [...conn.tools, created];
        conn.toolCount = conn.tools.length;
        conn.activeToolCount = conn.tools.filter(t => t.enabled).length;
        this.addToolTargetConn = null;
        this.snackBar.open(`Added ${created.toolName}`, 'OK', { duration: 2500 });
      },
      error: (err) => this.snackBar.open(err?.error?.message || 'Failed to add tool', 'Close', { duration: 3000 }),
    });
  }

  // Test Tool runner
  openTestModal(tool: ExternalToolDto): void {
    this.testingTool = tool;
    this.testResult = null;
    this.testUserToken = '';
    this.testArgsJson = this.buildSampleArgs(tool.inputSchema);
  }

  runToolTest(): void {
    if (!this.testingTool) return;
    let parsed: Record<string, any> = {};
    try {
      parsed = this.testArgsJson.trim() ? JSON.parse(this.testArgsJson) : {};
    } catch {
      this.snackBar.open('Arguments must be valid JSON', 'Close', { duration: 2500 });
      return;
    }
    this.testRunning = true;
    this.testResult = null;
    this.externalToolsService.testTool(this.testingTool.id, parsed, this.testUserToken.trim() || undefined).subscribe({
      next: (res) => {
        this.testRunning = false;
        this.testResult = res;
      },
      error: (err) => {
        this.testRunning = false;
        this.testResult = {
          success: false,
          latencyMs: 0,
          errorMessage: err?.error?.message || 'Test request failed',
        };
      },
    });
  }

  private buildSampleArgs(schemaJson: string): string {
    try {
      const schema = JSON.parse(schemaJson || '{}');
      const props = schema.properties || {};
      const sample: Record<string, any> = {};
      for (const k of Object.keys(props)) {
        const type = props[k]?.type;
        sample[k] = type === 'number' || type === 'integer' ? 1 : type === 'boolean' ? true : '';
      }
      return JSON.stringify(sample, null, 2);
    } catch {
      return '{}';
    }
  }

  private shouldSendAuthConfig(): boolean {
    return ['API_KEY', 'BEARER_STATIC', 'OAUTH2_CLIENT_CREDENTIALS'].includes(this.connAuthMode);
  }

  private resetCustomTool(): void {
    this.customTool = {
      toolName: '',
      description: '',
      httpMethod: 'GET',
      pathTemplate: '/orders/{orderId}',
      riskLevel: 'READ',
      allowPublicInvoke: false,
      inputSchema: '{\n  "type": "object",\n  "properties": {\n    "orderId": { "type": "string", "description": "Order ID" }\n  },\n  "required": ["orderId"]\n}',
    };
  }
}

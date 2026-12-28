import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AgentsService } from '../services/agents.service';
import { AiService } from '../../ai/services/ai.service';
import { AiMessage, AiModelOption, KbCollection } from '../../ai/models/ai.models';
import {
  AgentApiKeyDto,
  AgentConversationSummary,
  AgentDto,
  AgentToolOption,
  DEFAULT_WIDGET_CONFIG,
  WidgetConfig,
} from '../models/agent.models';

type EditorTab = 'settings' | 'embed' | 'logs';

interface ToolGroup {
  serverKey: string;
  serverName: string;
  tools: AgentToolOption[];
}

@Component({
  selector: 'app-agent-editor',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    MatSnackBarModule,
  ],
  templateUrl: './agent-editor.component.html',
  styleUrls: ['./agent-editor.component.scss'],
})
export class AgentEditorComponent implements OnInit {
  isNew = true;
  agentId: string | null = null;
  activeTab: EditorTab = 'settings';
  loading = false;
  saving = false;

  // Agent form fields
  name = '';
  slug = '';
  description = '';
  systemPrompt = 'You are a helpful AI assistant. Answer clearly and concisely using only the provided context when available.';
  provider = 'gemini';
  model = '';
  temperature = 0.2;
  collectionIds: string[] = [];
  allowedTools: string[] = [];
  allowPublicEmbed = true;
  allowedOrigins: string[] = ['http://localhost:4200', 'http://localhost:8081'];
  newOrigin = '';
  widgetConfig: WidgetConfig = { ...DEFAULT_WIDGET_CONFIG };
  status: 'ACTIVE' | 'PAUSED' = 'ACTIVE';

  readonly colorPresets = ['#4338ca', '#2563eb', '#059669', '#d97706', '#dc2626', '#111827'];

  // Reference data
  models: AiModelOption[] = [];
  collections: KbCollection[] = [];
  toolGroups: ToolGroup[] = [];

  // API Keys
  keys: AgentApiKeyDto[] = [];
  newKeyName = '';
  newKeyType: 'PUBLISHABLE' | 'SECRET' = 'PUBLISHABLE';
  newKeyRateLimit = 30;
  creatingKey = false;
  revealedKey: { name: string; keyType: string; rawKey: string } | null = null;

  // Logs
  conversations: AgentConversationSummary[] = [];
  selectedConv: AgentConversationSummary | null = null;
  convMessages: AiMessage[] = [];
  loadingMessages = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private agentsService: AgentsService,
    private aiService: AiService,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.loadReferenceData();

    const id = this.route.snapshot.paramMap.get('id');
    const tabParam = this.route.snapshot.queryParamMap.get('tab') as EditorTab | null;
    if (tabParam && ['settings', 'embed', 'logs'].includes(tabParam)) {
      this.activeTab = tabParam;
    }

    if (id && id !== 'new') {
      this.isNew = false;
      this.agentId = id;
      this.loadAgent(id);
    } else {
      this.isNew = true;
      this.activeTab = 'settings';
    }
  }

  private loadReferenceData(): void {
    this.aiService.getAvailableModels().subscribe({
      next: (list) => {
        this.models = list;
        if (this.isNew && !this.model) {
          const def = list.find(m => m.default && m.available) || list.find(m => m.available);
          if (def) {
            this.provider = def.provider;
            this.model = def.id;
          }
        }
      },
      error: () => {},
    });

    this.aiService.listCollections().subscribe({
      next: (list) => (this.collections = list),
      error: () => {},
    });

    this.agentsService.listAvailableTools().subscribe({
      next: (tools) => {
        const grouped = new Map<string, ToolGroup>();
        for (const t of tools) {
          if (!grouped.has(t.serverKey)) {
            grouped.set(t.serverKey, { serverKey: t.serverKey, serverName: t.serverName, tools: [] });
          }
          grouped.get(t.serverKey)!.tools.push(t);
        }
        this.toolGroups = Array.from(grouped.values());
      },
      error: () => {},
    });
  }

  private loadAgent(id: string): void {
    this.loading = true;
    this.agentsService.getAgent(id).subscribe({
      next: (agent) => {
        this.applyAgent(agent);
        this.loading = false;
        this.loadKeys(id);
        this.loadConversations(id);
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Agent not found', 'Close', { duration: 3000 });
        this.router.navigate(['/settings/ai/agents']);
      },
    });
  }

  private applyAgent(agent: AgentDto): void {
    this.agentId = agent.id;
    this.name = agent.name;
    this.slug = agent.slug;
    this.description = agent.description || '';
    this.systemPrompt = agent.systemPrompt;
    this.provider = agent.provider || 'gemini';
    this.model = agent.model || '';
    this.temperature = agent.temperature ?? 0.2;
    this.collectionIds = [...(agent.collectionIds || [])];
    this.allowedTools = [...(agent.allowedTools || [])];
    this.allowPublicEmbed = !!agent.allowPublicEmbed;
    this.allowedOrigins = [...(agent.allowedOrigins || [])];
    this.widgetConfig = { ...DEFAULT_WIDGET_CONFIG, ...(agent.widgetConfig || {}) };
    this.status = agent.status === 'PAUSED' ? 'PAUSED' : 'ACTIVE';
  }

  setTab(tab: EditorTab): void {
    this.activeTab = tab;
    if (this.agentId && tab === 'embed') this.loadKeys(this.agentId);
    if (this.agentId && tab === 'logs') this.loadConversations(this.agentId);
  }

  onModelChange(modelId: string): void {
    this.model = modelId;
    const found = this.models.find(m => m.id === modelId);
    if (found) {
      this.provider = found.provider;
    }
  }

  isCollectionSelected(id: string): boolean {
    return this.collectionIds.includes(id);
  }

  toggleCollection(id: string): void {
    if (this.isCollectionSelected(id)) {
      this.collectionIds = this.collectionIds.filter(c => c !== id);
    } else {
      this.collectionIds = [...this.collectionIds, id];
    }
  }

  isToolSelected(toolName: string): boolean {
    return this.allowedTools.includes(toolName);
  }

  toggleTool(toolName: string): void {
    if (this.isToolSelected(toolName)) {
      this.allowedTools = this.allowedTools.filter(t => t !== toolName);
    } else {
      this.allowedTools = [...this.allowedTools, toolName];
    }
  }

  addOrigin(): void {
    const cleaned = this.newOrigin.trim().replace(/\/+$/, '');
    if (!cleaned) return;
    if (!this.allowedOrigins.includes(cleaned)) {
      this.allowedOrigins = [...this.allowedOrigins, cleaned];
    }
    this.newOrigin = '';
  }

  removeOrigin(origin: string): void {
    this.allowedOrigins = this.allowedOrigins.filter(o => o !== origin);
  }

  save(): void {
    if (!this.name.trim() || !this.systemPrompt.trim()) {
      this.snackBar.open('Name and System Prompt are required', 'Close', { duration: 3000 });
      return;
    }
    this.saving = true;

    const payload = {
      name: this.name.trim(),
      slug: this.slug.trim() || undefined,
      description: this.description.trim() || undefined,
      systemPrompt: this.systemPrompt.trim(),
      provider: this.provider,
      model: this.model || undefined,
      temperature: Number(this.temperature),
      collectionIds: this.collectionIds,
      allowedTools: this.allowedTools,
      allowPublicEmbed: this.allowPublicEmbed,
      allowedOrigins: this.allowedOrigins,
      widgetConfig: this.widgetConfig,
    };

    if (this.isNew) {
      this.agentsService.createAgent(payload).subscribe({
        next: (created) => {
          this.saving = false;
          this.isNew = false;
          this.applyAgent(created);
          this.snackBar.open('Agent created! Now generate an API key in Embed & API Keys.', 'OK', { duration: 3500 });
          this.router.navigate(['/settings/ai/agents', created.id], { queryParams: { tab: 'embed' } });
          this.activeTab = 'embed';
          this.loadKeys(created.id);
        },
        error: (err) => {
          this.saving = false;
          this.snackBar.open(err?.error?.message || 'Failed to create agent', 'Close', { duration: 3500 });
        },
      });
    } else if (this.agentId) {
      this.agentsService.updateAgent(this.agentId, { ...payload, status: this.status }).subscribe({
        next: (updated) => {
          this.saving = false;
          this.applyAgent(updated);
          this.snackBar.open('Agent saved', 'OK', { duration: 2200 });
        },
        error: (err) => {
          this.saving = false;
          this.snackBar.open(err?.error?.message || 'Failed to save agent', 'Close', { duration: 3500 });
        },
      });
    }
  }

  // ── API Keys ──────────────────────────────────────────────────────────────

  loadKeys(agentId: string): void {
    this.agentsService.listKeys(agentId).subscribe({
      next: (list) => (this.keys = list),
      error: () => {},
    });
  }

  createKey(): void {
    if (!this.agentId) return;
    this.creatingKey = true;
    this.agentsService.createKey(this.agentId, {
      name: this.newKeyName.trim() || undefined,
      keyType: this.newKeyType,
      rateLimitPerMin: this.newKeyRateLimit || 30,
    }).subscribe({
      next: (resp) => {
        this.creatingKey = false;
        this.newKeyName = '';
        this.revealedKey = {
          name: resp.key.name,
          keyType: resp.key.keyType,
          rawKey: resp.rawKey,
        };
        this.loadKeys(this.agentId!);
      },
      error: () => {
        this.creatingKey = false;
        this.snackBar.open('Failed to create API key', 'Close', { duration: 3000 });
      },
    });
  }

  rotateKey(key: AgentApiKeyDto): void {
    if (!this.agentId) return;
    if (!confirm(`Rotate "${key.name}"? The old key will stop working immediately.`)) return;
    this.agentsService.rotateKey(this.agentId, key.id).subscribe({
      next: (resp) => {
        this.revealedKey = {
          name: resp.key.name,
          keyType: resp.key.keyType,
          rawKey: resp.rawKey,
        };
        this.loadKeys(this.agentId!);
      },
      error: () => this.snackBar.open('Failed to rotate key', 'Close', { duration: 3000 }),
    });
  }

  revokeKey(key: AgentApiKeyDto): void {
    if (!this.agentId) return;
    if (!confirm(`Revoke "${key.name}"? Any website or app using it will lose access immediately.`)) return;
    this.agentsService.revokeKey(this.agentId, key.id).subscribe({
      next: () => {
        this.keys = this.keys.filter(k => k.id !== key.id);
        this.snackBar.open('API key revoked', 'OK', { duration: 2500 });
      },
      error: () => this.snackBar.open('Failed to revoke key', 'Close', { duration: 3000 }),
    });
  }

  get embedSnippet(): string {
    const scriptUrl = this.agentsService.getWidgetScriptUrl();
    const embedBase = window.location.origin;
    const keyPlaceholder = this.revealedKey && this.revealedKey.keyType === 'PUBLISHABLE'
      ? this.revealedKey.rawKey
      : (this.keys.find(k => k.keyType === 'PUBLISHABLE')?.keyPrefix || 'pk_live_YOUR_KEY');
    return `<script\n  src="${scriptUrl}"\n  data-agent="${this.slug || 'your-agent-slug'}"\n  data-key="${keyPlaceholder}"\n  data-embed-base="${embedBase}">\n</script>`;
  }

  copyText(value: string, label: string): void {
    navigator.clipboard.writeText(value).then(() => {
      this.snackBar.open(`${label} copied!`, 'OK', { duration: 2000 });
    });
  }

  // ── Logs ──────────────────────────────────────────────────────────────────

  loadConversations(agentId: string): void {
    this.agentsService.listConversations(agentId).subscribe({
      next: (list) => (this.conversations = list),
      error: () => {},
    });
  }

  selectConversation(conv: AgentConversationSummary): void {
    if (!this.agentId) return;
    this.selectedConv = conv;
    this.loadingMessages = true;
    this.agentsService.getConversationMessages(this.agentId, conv.id).subscribe({
      next: (msgs) => {
        this.convMessages = msgs;
        this.loadingMessages = false;
      },
      error: () => (this.loadingMessages = false),
    });
  }

  get groupedProviderModels(): AiModelOption[] {
    return this.models;
  }

  get currentSelectedKeyPrefix(): string {
    return this.revealedKey?.rawKey || '';
  }
}

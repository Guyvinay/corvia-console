import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/services/auth.service';
import { AiChatService } from '../../ai/services/ai-chat.service';

export interface TenantLlmProvider {
  provider: string;
  displayName: string;
  baseUrl?: string | null;
  defaultBaseUrl: string;
  defaultModel: string;
  enabled: boolean;
  configured: boolean;
  usingPlatformFallback: boolean;
  apiKeyHint?: string | null;
  lastTestedAt?: string | null;
  lastTestStatus?: 'OK' | 'FAILED' | string | null;
  lastTestError?: string | null;
  updatedAt?: string | null;
}

export interface TestLlmResult {
  success: boolean;
  message: string;
  latencyMs: number;
  modelUsed: string;
}

@Component({
  selector: 'app-llm-providers',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
  ],
  templateUrl: './llm-providers.component.html',
  styleUrls: ['./llm-providers.component.scss'],
})
export class LlmProvidersComponent implements OnInit {
  private readonly baseUrl = `${environment.aiUrl}/api/v1/llm-providers`;

  providers: TenantLlmProvider[] = [];
  loading = true;
  canManage = false;

  // Modal state
  editing: TenantLlmProvider | null = null;
  formApiKey = '';
  formBaseUrl = '';
  formDefaultModel = '';
  formEnabled = true;
  saving = false;

  testingProvider: string | null = null;
  deletingProvider: string | null = null;

  readonly modelSuggestions: Record<string, string[]> = {
    openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
    anthropic: ['claude-3-5-haiku-20241022', 'claude-sonnet-4-20250514', 'claude-3-7-sonnet-20250219'],
    gemini: ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-pro'],
  };

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private aiChatService: AiChatService,
    private snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.canManage = this.authService.isAdmin || this.authService.isSuperAdmin;
    this.load();
  }

  load(): void {
    this.loading = true;
    this.http.get<TenantLlmProvider[]>(this.baseUrl).subscribe({
      next: list => {
        this.providers = list || [];
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Failed to load LLM providers.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  openConfigure(p: TenantLlmProvider): void {
    this.editing = p;
    this.formApiKey = '';
    this.formBaseUrl = p.baseUrl || '';
    this.formDefaultModel = p.defaultModel || '';
    this.formEnabled = p.configured ? p.enabled : true;
  }

  closeModal(): void {
    this.editing = null;
    this.formApiKey = '';
    this.formBaseUrl = '';
    this.formDefaultModel = '';
    this.saving = false;
  }

  save(): void {
    if (!this.editing || this.saving) return;
    const hasExistingTenantKey = !!this.editing.apiKeyHint;
    if (!hasExistingTenantKey && !this.formApiKey.trim()) {
      this.snackBar.open('Please enter an API key.', 'Dismiss', { duration: 3000 });
      return;
    }

    this.saving = true;
    const payload = {
      apiKey: this.formApiKey.trim() || null,
      baseUrl: this.formBaseUrl.trim(),
      defaultModel: this.formDefaultModel.trim(),
      enabled: this.formEnabled,
    };

    this.http.put<TenantLlmProvider>(`${this.baseUrl}/${this.editing.provider}`, payload).subscribe({
      next: () => {
        const name = this.editing!.displayName;
        this.closeModal();
        this.load();
        this.aiChatService.loadAvailableModels();
        this.snackBar.open(`${name} key saved securely (AES-256-GCM).`, 'OK', { duration: 4000 });
      },
      error: err => {
        this.saving = false;
        const msg = err?.error?.message || err?.error?.errorMsg || 'Failed to save provider key.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  test(p: TenantLlmProvider): void {
    if (this.testingProvider) return;
    this.testingProvider = p.provider;
    this.http.post<TestLlmResult>(`${this.baseUrl}/${p.provider}/test`, {}).subscribe({
      next: res => {
        this.testingProvider = null;
        this.load();
        const msg = res.success
          ? `${p.displayName}: ${res.message} (${res.latencyMs} ms)`
          : `${p.displayName} test failed: ${res.message}`;
        this.snackBar.open(msg, 'OK', { duration: res.success ? 4500 : 7000 });
      },
      error: err => {
        this.testingProvider = null;
        const msg = err?.error?.message || 'Test request failed.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  remove(p: TenantLlmProvider): void {
    if (!confirm(`Remove the saved API key for ${p.displayName}? Agents using this provider will stop working until a new key is added.`)) {
      return;
    }
    this.deletingProvider = p.provider;
    this.http.delete<void>(`${this.baseUrl}/${p.provider}`).subscribe({
      next: () => {
        this.deletingProvider = null;
        this.load();
        this.aiChatService.loadAvailableModels();
        this.snackBar.open(`${p.displayName} key removed.`, 'OK', { duration: 3500 });
      },
      error: () => {
        this.deletingProvider = null;
        this.snackBar.open('Failed to remove key.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  providerIcon(key: string): string {
    return ({ openai: 'psychology', anthropic: 'auto_awesome', gemini: 'spark' } as any)[key] || 'cloud';
  }

  providerAccent(key: string): string {
    return ({ openai: '#10a37f', anthropic: '#d97706', gemini: '#4f46e5' } as any)[key] || '#64748b';
  }

  providerDesc(key: string): string {
    return ({
      openai: 'GPT-4o, GPT-4.1, and compatible endpoints (Azure, Groq, OpenRouter, vLLM).',
      anthropic: 'Claude Sonnet & Claude Haiku models for reasoning and tool calling.',
      gemini: 'Google Gemini Flash & Pro models via Gemini OpenAI-compatible API.',
    } as any)[key] || '';
  }

  keyPlaceholder(key: string): string {
    return ({ openai: 'sk-...', anthropic: 'sk-ant-...', gemini: 'AIza...' } as any)[key] || 'Paste API key…';
  }

  statusBadge(p: TenantLlmProvider): { label: string; cls: string } {
    if (p.apiKeyHint && !p.enabled) return { label: 'Disabled', cls: 'badge--grey' };
    if (p.apiKeyHint && p.lastTestStatus === 'FAILED') return { label: 'Test Failed', cls: 'badge--red' };
    if (p.apiKeyHint) return { label: 'BYOK Active', cls: 'badge--green' };
    if (p.usingPlatformFallback) return { label: 'Platform Env', cls: 'badge--blue' };
    return { label: 'Not Configured', cls: 'badge--amber' };
  }
}

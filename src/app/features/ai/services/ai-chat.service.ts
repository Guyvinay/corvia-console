import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import {
  AiUiMessage, AiChatMode, AiEventType,
  AiConversation, ToolCallIndicator, TOOL_LABELS,
  AiModelOption,
} from '../models/ai.models';
import { AiService } from './ai.service';
import { AgentsService } from '../../agents/services/agents.service';
import { AgentDto } from '../../agents/models/agent.models';
import { environment } from '../../../../environments/environment';
import { createTraceHeaders } from '../../../core/utils/trace-headers.util';

/**
 * Manages AI chat state and SSE streaming.
 *
 * Why fetch() instead of HttpClient for streaming?
 * Angular's HttpClient buffers the entire response before emitting.
 * The native fetch() API exposes a ReadableStream, which gives us
 * each SSE chunk as it arrives — exactly what we need for token streaming.
 *
 * SSE format from backend:
 *   event: token
 *   data: {"conversationId":"...","type":"TOKEN","content":"Hello "}
 *
 *   event: done
 *   data: {"type":"DONE","conversationId":"..."}
 */
@Injectable({ providedIn: 'root' })
export class AiChatService implements OnDestroy {

  // ── State ────────────────────────────────────────────────────────────────
  private _messages$      = new BehaviorSubject<AiUiMessage[]>([]);
  private _streaming$     = new BehaviorSubject<boolean>(false);
  private _mode$          = new BehaviorSubject<AiChatMode>('GENERAL_CHAT');
  private _conversations$ = new BehaviorSubject<AiConversation[]>([]);
  private _activeConvId$  = new BehaviorSubject<string | null>(null);
  private _availableModels$ = new BehaviorSubject<AiModelOption[]>([]);
  private _selectedModel$   = new BehaviorSubject<AiModelOption | null>(null);
  private _availableAgents$ = new BehaviorSubject<AgentDto[]>([]);
  private _selectedAgent$   = new BehaviorSubject<AgentDto | null>(null);
  private _error$           = new Subject<string>();

  readonly messages$        = this._messages$.asObservable();
  readonly streaming$       = this._streaming$.asObservable();
  readonly mode$            = this._mode$.asObservable();
  readonly conversations$   = this._conversations$.asObservable();
  readonly activeConvId$    = this._activeConvId$.asObservable();
  readonly availableModels$ = this._availableModels$.asObservable();
  readonly selectedModel$   = this._selectedModel$.asObservable();
  readonly availableAgents$ = this._availableAgents$.asObservable();
  readonly selectedAgent$   = this._selectedAgent$.asObservable();
  readonly error$           = this._error$.asObservable();

  private activeCollectionIds: string[] = [];
  private activeDocumentIds: string[] = [];
  private abortController: AbortController | null = null;

  // ADAPT: add aiUrl to environment.ts
  private readonly chatUrl: string;

  constructor(
    private authService: AuthService,
    private aiService: AiService,
    private agentsService: AgentsService,
  ) {
    this.chatUrl = `${environment.aiUrl}/api/v1/assistant/chat`;
    this.loadConversations();
    this.loadAvailableModels();
    this.loadAvailableAgents();
  }

  // ── Public API ───────────────────────────────────────────────────────────

  get selectedAgent(): AgentDto | null {
    return this._selectedAgent$.value;
  }

  selectAgent(agent: AgentDto | null, startFresh = true): void {
    this._selectedAgent$.next(agent);
    try {
      if (agent) {
        localStorage.setItem('corvia_ai_selected_agent', agent.id);
        if (agent.model) {
          const matchedModel = this._availableModels$.value.find(m => m.id === agent.model);
          if (matchedModel) this._selectedModel$.next(matchedModel);
        }
      } else {
        localStorage.removeItem('corvia_ai_selected_agent');
      }
    } catch { /* ignore */ }
    if (startFresh) {
      this.startNewConversation();
    }
  }

  loadAvailableAgents(): void {
    this.agentsService.listAgents().subscribe({
      next: agents => {
        const active = agents.filter(a => a.status === 'ACTIVE');
        this._availableAgents$.next(active);
        const savedId = localStorage.getItem('corvia_ai_selected_agent');
        if (savedId) {
          const matched = active.find(a => a.id === savedId) ?? null;
          this._selectedAgent$.next(matched);
        }
      },
      error: () => {
        this._availableAgents$.next([]);
      }
    });
  }

  get selectedModel(): AiModelOption | null {
    return this._selectedModel$.value;
  }

  selectModel(model: AiModelOption): void {
    this._selectedModel$.next(model);
    try {
      localStorage.setItem('corvia_ai_selected_model', model.id);
    } catch { /* ignore */ }
  }

  loadAvailableModels(): void {
    this.aiService.getAvailableModels().subscribe({
      next: models => {
        this._availableModels$.next(models);
        const savedModelId = localStorage.getItem('corvia_ai_selected_model');
        const matched = models.find(m => m.id === savedModelId);
        if (matched) {
          this._selectedModel$.next(matched);
        } else {
          const defaultModel = models.find(m => m.default) ?? models[0];
          if (defaultModel) {
            this._selectedModel$.next(defaultModel);
          }
        }
      },
      error: err => {
        console.error('[AI] Failed to fetch available models', err);
        // Fallback default local model
        const fallbackDefault: AiModelOption = {
          id: 'llama3.2:3b',
          name: 'Llama 3.2 (3B)',
          provider: 'ollama',
          local: true,
          available: true,
          badge: 'Default • Fast',
          description: 'Runs locally on machine'
        };
        this._availableModels$.next([fallbackDefault]);
        this._selectedModel$.next(fallbackDefault);
      }
    });
  }

  setMode(mode: AiChatMode): void {
    this._mode$.next(mode);
  }

  setKnowledgeScope(collectionIds: string[], documentIds: string[] = []): void {
    this.activeCollectionIds = collectionIds;
    this.activeDocumentIds = documentIds;
  }

  get currentMode(): AiChatMode { return this._mode$.value; }

  /**
   * Send a message and stream the response.
   * Each TOKEN event appends to the last ASSISTANT message in real time.
   */
  async send(userText: string): Promise<void> {
    if (this._streaming$.value) return;

    const trimmed = userText.trim();
    if (!trimmed) return;

    // Add user message immediately
    this.appendMessage({
      id: `user-${Date.now()}`,
      role: 'USER',
      content: trimmed,
      streaming: false,
      timestamp: new Date(),
    });

    // Placeholder for assistant response
    const assistantId = `asst-${Date.now()}`;
    this.appendMessage({
      id: assistantId,
      role: 'ASSISTANT',
      content: '',
      streaming: true,
      timestamp: new Date(),
      toolCalls: [],
    });

    this._streaming$.next(true);
    this.abortController = new AbortController();

    try {
      const token = this.authService.getToken();
      const currentModel = this._selectedModel$.value;
      const body: any = {
        message: trimmed,
        mode: this._mode$.value,
        conversationId: this._activeConvId$.value ?? undefined,
        model: currentModel?.id,
        provider: currentModel?.provider,
      };
      if (this._mode$.value === 'ASSISTANT' && this._selectedAgent$.value) {
        body.agentId = this._selectedAgent$.value.id;
      }
      if (this._mode$.value === 'KNOWLEDGE_QA') {
        if (this.activeCollectionIds.length) body.collectionIds = this.activeCollectionIds;
        if (this.activeDocumentIds.length) body.documentIds = this.activeDocumentIds;
      }

      const response = await fetch(this.chatUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          'Authorization': `Bearer ${token}`,
          ...createTraceHeaders(),
        },
        body: JSON.stringify(body),
        signal: this.abortController.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      await this.readStream(response, assistantId);

    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.error('[AI] Stream error', err);
      this.updateMessage(assistantId, {
        content: 'Something went wrong. Please try again.',
        streaming: false,
      });
      this._error$.next('Failed to get a response. Please try again.');
    } finally {
      this._streaming$.next(false);
      this.abortController = null;
    }
  }

  stopStreaming(): void {
    this.abortController?.abort();
    // Mark last assistant message as no longer streaming
    const msgs = this._messages$.value;
    const last = msgs[msgs.length - 1];
    if (last?.streaming) {
      this.updateMessage(last.id, { streaming: false });
    }
    this._streaming$.next(false);
  }

  startNewConversation(): void {
    this._messages$.next([]);
    this._activeConvId$.next(null);
  }

  loadConversation(conversationId: string): void {
    this._activeConvId$.next(conversationId);
    this._messages$.next([]);
    this.aiService.getMessages(conversationId).subscribe({
      next: msgs => {
        const uiMsgs: AiUiMessage[] = msgs.map(m => ({
          id: m.id,
          role: m.role,
          content: m.content,
          streaming: false,
          timestamp: new Date(m.createdAt),
          citations: this.parseCitations(m.citations),
          promptTokens: m.promptTokens,
          completionTokens: m.completionTokens,
          totalTokens: m.totalTokens,
        }));
        this._messages$.next(uiMsgs);
      },
      error: err => console.error('[AI] Failed to load messages', err),
    });
  }

  loadConversations(): void {
    
    this.aiService.listConversations(this.authService.currentUser.id).subscribe({
      next: convos => this._conversations$.next(convos),
      error: err => console.error('[AI] Failed to load conversations', err),
    });
  }

  deleteConversation(id: string): void {
    this.aiService.deleteConversation(id).subscribe({
      next: () => {
        const updated = this._conversations$.value.filter(c => c.id !== id);
        this._conversations$.next(updated);
        if (this._activeConvId$.value === id) {
          this.startNewConversation();
        }
      },
    });
  }

  // ── SSE parsing ──────────────────────────────────────────────────────────

  private async readStream(response: Response, assistantMsgId: string): Promise<void> {
    const reader  = response.body!.getReader();
    const decoder = new TextDecoder();
    let   buffer  = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // SSE frames are separated by double newline
      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';  // keep incomplete frame

      for (const frame of frames) {
        this.processFrame(frame, assistantMsgId);
      }
    }
  }

  private processFrame(frame: string, assistantMsgId: string): void {
    // Each SSE frame looks like:
    //   event: token
    //   data: {"type":"TOKEN","content":"Hello ","conversationId":"..."}
    const dataLine = frame.split('\n').find(l => l.startsWith('data:'));
    if (!dataLine) return;

    try {
      const payload = JSON.parse(dataLine.slice(5).trim());
      const type: AiEventType = payload.type;

      switch (type) {

        case 'CONVERSATION_CREATED':
          // First event — store the conversationId
          if (payload.conversationId) {
            this._activeConvId$.next(payload.conversationId);
            // Reload conversation list to include new one
            this.loadConversations();
          }
          break;

        case 'TOKEN':
          // Append token to the streaming assistant message
          this.appendToken(assistantMsgId, payload.content ?? '');
          break;

        case 'TOOL_STARTED': {
          const raw = payload.content ?? '';
          let toolName = raw;
          let detail = '';
          let server = '';
          if (raw.includes('|')) {
            const parts = raw.split('|');
            toolName = parts[0].trim();
            detail = parts.slice(1).join('|').trim();
            if (detail.includes(' • ')) {
              server = detail.split(' • ')[0].trim();
            } else {
              server = detail;
            }
          }

          let label = TOOL_LABELS[toolName];
          if (!label) {
            const formattedName = toolName
              .replace(/([A-Z])/g, ' $1')
              .replace(/_/g, ' ')
              .trim();
            label = `Executing ${formattedName}…`;
          }
          if (server && !label.includes(server)) {
            label = `${label.replace(/…$/, '')} on ${server}…`;
          }

          const indicator: ToolCallIndicator = {
            toolName,
            status: 'running',
            label,
            server: server || undefined,
            detail: detail || undefined,
          };
          this.addToolIndicator(assistantMsgId, indicator);
          break;
        }

        case 'TOOL_COMPLETED': {
          const raw = payload.content ?? '';
          let toolName = raw;
          let status: 'done' | 'failed' = 'done';
          let durationMs: number | undefined;

          if (raw.includes('|')) {
            const parts = raw.split('|');
            toolName = parts[0].trim();
            if (parts[2]?.trim() === 'FAILED') {
              status = 'failed';
            }
            if (parts[3]) {
              const parsedDuration = parseInt(parts[3].trim(), 10);
              if (!isNaN(parsedDuration)) durationMs = parsedDuration;
            }
          }
          this.completeToolIndicator(assistantMsgId, toolName, status, durationMs);
          break;
        }

        case 'CITATIONS':
          this.updateMessage(assistantMsgId, {
            citations: payload.citations ?? [],
          });
          break;

        case 'DONE':
          this.updateMessage(assistantMsgId, {
            streaming: false,
            promptTokens: payload.promptTokens,
            completionTokens: payload.completionTokens,
            totalTokens: payload.totalTokens,
          });
          break;

        case 'ERROR':
          this.updateMessage(assistantMsgId, {
            content: payload.content ?? 'An error occurred.',
            streaming: false,
          });
          this._error$.next(payload.content ?? 'An error occurred.');
          break;
      }
    } catch (e) {
      console.warn('[AI] Failed to parse SSE frame', frame, e);
    }
  }

  // ── Message mutation helpers ─────────────────────────────────────────────

  private appendMessage(msg: AiUiMessage): void {
    this._messages$.next([...this._messages$.value, msg]);
  }

  private updateMessage(id: string, patch: Partial<AiUiMessage>): void {
    this._messages$.next(
      this._messages$.value.map(m => m.id === id ? { ...m, ...patch } : m)
    );
  }

  private appendToken(id: string, token: string): void {
    this._messages$.next(
      this._messages$.value.map(m =>
        m.id === id ? { ...m, content: m.content + token } : m
      )
    );
  }

  private addToolIndicator(msgId: string, indicator: ToolCallIndicator): void {
    this._messages$.next(
      this._messages$.value.map(m => {
        if (m.id !== msgId) return m;
        return { ...m, toolCalls: [...(m.toolCalls ?? []), indicator] };
      })
    );
  }

  private completeToolIndicator(
    msgId: string,
    toolName: string,
    status: 'done' | 'failed' = 'done',
    durationMs?: number
  ): void {
    this._messages$.next(
      this._messages$.value.map(m => {
        if (m.id !== msgId) return m;
        let updated = false;
        // Match the most recent running tool call with this toolName (or any running tool call)
        const reversed = [...(m.toolCalls ?? [])].reverse();
        const updatedList = reversed.map(tc => {
          if (!updated && tc.status === 'running' && (tc.toolName === toolName || !toolName)) {
            updated = true;
            return { ...tc, status, durationMs: durationMs ?? tc.durationMs };
          }
          return tc;
        }).reverse();
        return { ...m, toolCalls: updatedList };
      })
    );
  }

  private parseCitations(raw?: string): import('../models/ai.models').Citation[] | undefined {
    if (!raw) return undefined;
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  ngOnDestroy(): void {
    this.abortController?.abort();
  }
}

import {
  Component, OnInit, OnDestroy, AfterViewChecked,
  ViewChild, ElementRef, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { MarkdownPipe } from '../../core/pipes/markdown.pipe';
import { ToolIndicatorComponent } from '../ai/chat/tool-indicator/tool-indicator.component';
import { VoiceRecognitionService } from '../ai/services/voice-recognition.service';
import { Citation, TOOL_LABELS, ToolCallIndicator } from '../ai/models/ai.models';
import { DEFAULT_WIDGET_CONFIG, WidgetConfig } from '../agents/models/agent.models';

interface EmbedMessage {
  id: string;
  role: 'USER' | 'ASSISTANT' | 'ERROR';
  content: string;
  streaming: boolean;
  toolCalls: ToolCallIndicator[];
  citations: Citation[];
}

@Component({
  selector: 'app-embed-chat',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MarkdownPipe, ToolIndicatorComponent],
  templateUrl: './embed-chat.component.html',
  styleUrls: ['./embed-chat.component.scss'],
})
export class EmbedChatComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('messagesEl') messagesEl?: ElementRef<HTMLDivElement>;

  slug = '';
  apiBase = environment.aiUrl;
  apiKey = '';
  sessionToken: string | null = null;
  parentOrigin = '*';
  inlineMode = false;
  expanded = false;

  externalUserId: string | null = null;
  externalUserLabel: string | null = null;
  cachedUserToken: string | null = null;
  hostHasTokenProvider = false;
  allowedOrigins: string[] = [];

  config: WidgetConfig = { ...DEFAULT_WIDGET_CONFIG };
  messages: EmbedMessage[] = [];
  inputText = '';
  streaming = false;
  conversationId: string | null = null;
  visitorSessionId = '';
  configError = '';

  private abortController: AbortController | null = null;
  private shouldScroll = false;
  private tokenWaiters = new Map<string, (token: string | null) => void>();
  private messageListener = (event: MessageEvent) => this.handleParentMessage(event);
  private destroy$ = new Subject<void>();
  private voiceBaseText = '';

  voiceSupported = false;
  isListening = false;

  constructor(
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    private voiceService: VoiceRecognitionService,
  ) {}

  ngOnInit(): void {
    this.voiceSupported = this.voiceService.isSupported();
    this.voiceService.isListening$.pipe(takeUntil(this.destroy$)).subscribe(listening => {
      this.isListening = listening;
      this.cdr.markForCheck();
    });
    this.voiceService.text$.pipe(takeUntil(this.destroy$)).subscribe(res => {
      const sep = this.voiceBaseText && !this.voiceBaseText.endsWith(' ') ? ' ' : '';
      this.inputText = (this.voiceBaseText + sep + res.transcript).trim();
      this.cdr.markForCheck();
    });
    this.slug = this.route.snapshot.paramMap.get('slug') || '';
    const qp = this.route.snapshot.queryParamMap;
    this.apiKey = qp.get('key') || '';
    this.apiBase = (qp.get('apiBase') || environment.aiUrl).replace(/\/+$/, '');
    this.parentOrigin = qp.get('parent') || '*';
    this.inlineMode = qp.get('mode') === 'inline';

    const prefix = `corvia_embed_${this.slug}`;
    this.visitorSessionId = this.getOrCreateSessionId(prefix);
    this.conversationId = localStorage.getItem(`${prefix}_conv`);

    window.addEventListener('message', this.messageListener);

    // Notify host launcher that Angular embed is mounted & ready to receive auth/user state
    this.postToParent('ready', { slug: this.slug });

    // Load agent theme & greeting immediately if key is already present
    if (this.apiKey) {
      this.loadRemoteConfig();
    } else {
      this.pushGreeting();
    }
  }

  ngAfterViewChecked(): void {
    if (this.shouldScroll && this.messagesEl) {
      const el = this.messagesEl.nativeElement;
      el.scrollTop = el.scrollHeight;
      this.shouldScroll = false;
    }
  }

  ngOnDestroy(): void {
    if (this.isListening) {
      this.voiceService.stop();
    }
    this.destroy$.next();
    this.destroy$.complete();
    window.removeEventListener('message', this.messageListener);
    this.abortController?.abort();
  }

  toggleVoice(): void {
    if (this.isListening) {
      this.voiceService.stop();
    } else {
      this.voiceBaseText = this.inputText.trim();
      this.voiceService.start();
    }
  }

  private handleParentMessage(event: MessageEvent): void {
    if (this.parentOrigin !== '*' && event.origin !== this.parentOrigin) return;
    if (this.allowedOrigins.length > 0 && !this.isOriginAllowed(event.origin)) return;

    const msg = event.data;
    if (!msg || msg.source !== 'corvia-host') return;

    if (msg.type === 'init' && msg.payload) {
      const p = msg.payload;
      if (p.apiBase) this.apiBase = String(p.apiBase).replace(/\/+$/, '');
      if (p.apiKey) this.apiKey = String(p.apiKey);
      this.sessionToken = p.sessionToken || null;
      this.externalUserId = p.user?.id || null;
      this.externalUserLabel = p.user?.label || null;
      this.cachedUserToken = p.user?.token || null;
      this.hostHasTokenProvider = !!p.hasTokenProvider;

      if (this.apiKey || this.sessionToken) {
        this.loadRemoteConfig();
      }
    } else if (msg.type === 'token' && msg.payload) {
      const resolver = this.tokenWaiters.get(msg.payload.requestId);
      if (resolver) {
        this.tokenWaiters.delete(msg.payload.requestId);
        resolver(msg.payload.token || null);
      }
    }
  }

  private async loadRemoteConfig(): Promise<void> {
    try {
      const headers: Record<string, string> = {};
      if (this.sessionToken) headers['X-Embed-Session'] = this.sessionToken;
      else if (this.apiKey) headers['X-Agent-Key'] = this.apiKey;

      const res = await fetch(`${this.apiBase}/api/v1/public/agents/${encodeURIComponent(this.slug)}/config`, { headers });
      if (!res.ok) {
        this.configError = `Unable to load agent (${res.status})`;
        this.cdr.markForCheck();
        return;
      }
      const data = await res.json();
      if (data.widgetConfig) {
        this.config = { ...DEFAULT_WIDGET_CONFIG, ...data.widgetConfig };
      } else if (data.name) {
        this.config.title = data.name;
      }
      if (Array.isArray(data.allowedOrigins)) {
        this.allowedOrigins = data.allowedOrigins;
      }
      this.configError = '';
      this.postToParent('theme', { primaryColor: this.config.primaryColor });
    } catch {
      this.configError = 'Could not reach Corvia AI server.';
    } finally {
      if (this.messages.length === 0) {
        this.pushGreeting();
      }
      this.cdr.markForCheck();
    }
  }

  private pushGreeting(): void {
    this.messages = [{
      id: 'greeting',
      role: 'ASSISTANT',
      content: this.config.greeting || DEFAULT_WIDGET_CONFIG.greeting,
      streaming: false,
      toolCalls: [],
      citations: [],
    }];
    this.shouldScroll = true;
    this.cdr.markForCheck();
  }

  newChat(): void {
    this.abortController?.abort();
    this.streaming = false;
    this.conversationId = null;
    localStorage.removeItem(`corvia_embed_${this.slug}_conv`);
    this.pushGreeting();
  }

  closeWidget(): void {
    this.postToParent('close', {});
  }

  toggleExpand(): void {
    this.expanded = !this.expanded;
    this.postToParent('resize', { expanded: this.expanded });
  }

  stopStreaming(): void {
    this.abortController?.abort();
    const last = this.messages[this.messages.length - 1];
    if (last?.streaming) last.streaming = false;
    this.streaming = false;
    this.cdr.markForCheck();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  async send(): Promise<void> {
    if (this.isListening) {
      this.voiceService.stop();
    }
    const text = this.inputText.trim();
    if (!text || this.streaming) return;
    if (!this.apiKey && !this.sessionToken) {
      this.messages.push({
        id: `err-${Date.now()}`,
        role: 'ERROR',
        content: 'Missing API key or embed session token.',
        streaming: false,
        toolCalls: [],
        citations: [],
      });
      return;
    }

    this.inputText = '';
    this.voiceBaseText = '';
    this.streaming = true;
    this.messages.push({
      id: `user-${Date.now()}`,
      role: 'USER',
      content: text,
      streaming: false,
      toolCalls: [],
      citations: [],
    });

    const botMsg: EmbedMessage = {
      id: `bot-${Date.now()}`,
      role: 'ASSISTANT',
      content: '',
      streaming: true,
      toolCalls: [],
      citations: [],
    };
    this.messages.push(botMsg);
    this.shouldScroll = true;
    this.cdr.markForCheck();

    this.abortController = new AbortController();

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream',
      };
      if (this.sessionToken) headers['X-Embed-Session'] = this.sessionToken;
      if (this.apiKey) headers['X-Agent-Key'] = this.apiKey;

      const userToken = await this.resolveLiveUserToken();
      if (userToken) {
        headers['X-User-Token'] = userToken.startsWith('Bearer ') ? userToken : `Bearer ${userToken}`;
      }

      const res = await fetch(`${this.apiBase}/api/v1/public/agents/${encodeURIComponent(this.slug)}/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          conversationId: this.conversationId,
          visitorSessionId: this.visitorSessionId,
          externalUserId: this.externalUserId,
          externalUserLabel: this.externalUserLabel,
          message: text,
        }),
        signal: this.abortController.signal,
      });

      if (!res.ok || !res.body) {
        botMsg.role = 'ERROR';
        botMsg.content = `Request failed (HTTP ${res.status}).`;
        botMsg.streaming = false;
        return;
      }

      await this.readSseStream(res, botMsg);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      botMsg.role = 'ERROR';
      botMsg.content = 'Network error. Please try again.';
    } finally {
      botMsg.streaming = false;
      this.streaming = false;
      this.abortController = null;
      this.shouldScroll = true;
      this.cdr.markForCheck();
    }
  }

  private async readSseStream(response: Response, botMsg: EmbedMessage): Promise<void> {
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() || '';

      for (const frame of frames) {
        const dataLines = frame
          .split(/\r?\n/)
          .filter(l => l.startsWith('data:'))
          .map(l => l.slice(5).trim());
        if (!dataLines.length) continue;

        let payload: any;
        try { payload = JSON.parse(dataLines.join('\n')); } catch { continue; }

        if (payload.conversationId) {
          this.conversationId = payload.conversationId;
          localStorage.setItem(`corvia_embed_${this.slug}_conv`, payload.conversationId);
        }

        if (payload.type === 'TOKEN' && payload.content) {
          botMsg.content += payload.content;
        } else if (payload.type === 'CITATIONS' && Array.isArray(payload.citations)) {
          botMsg.citations = this.dedupeCitations(payload.citations);
        } else if (payload.type === 'TOOL_STARTED' && payload.content) {
          const [toolName, detail] = String(payload.content).split('|');
          botMsg.toolCalls = [...botMsg.toolCalls, {
            toolName,
            server: detail || undefined,
            status: 'running',
            label: TOOL_LABELS[toolName] || `Executing ${toolName}…`,
          }];
        } else if (payload.type === 'TOOL_COMPLETED' && payload.content) {
          const [toolName] = String(payload.content).split('|');
          const match = [...botMsg.toolCalls].reverse().find(t => t.toolName === toolName && t.status === 'running');
          if (match) match.status = 'done';
        } else if (payload.type === 'ERROR') {
          botMsg.role = 'ERROR';
          botMsg.content = payload.content || 'Something went wrong.';
        }

        this.shouldScroll = true;
        this.cdr.markForCheck();
      }
    }
  }

  private resolveLiveUserToken(): Promise<string | null> {
    if (this.hostHasTokenProvider && window.parent !== window) {
      return new Promise((resolve) => {
        const reqId = `tok-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const timer = setTimeout(() => {
          this.tokenWaiters.delete(reqId);
          resolve(this.cachedUserToken);
        }, 1500);
        this.tokenWaiters.set(reqId, (tok) => {
          clearTimeout(timer);
          resolve(tok);
        });
        this.postToParent('request-token', { requestId: reqId });
      });
    }
    return Promise.resolve(this.cachedUserToken);
  }

  private dedupeCitations(list: Citation[]): Citation[] {
    const seen = new Set<string>();
    return list.filter(c => {
      const key = c.filename || c.title || c.documentId;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private isOriginAllowed(origin: string): boolean {
    const lower = origin.toLowerCase().replace(/\/+$/, '');
    return this.allowedOrigins.some(p => {
      const norm = p.trim().toLowerCase().replace(/\/+$/, '');
      if (norm === '*' || norm === lower) return true;
      if (norm.startsWith('https://*.') || norm.startsWith('http://*.')) {
        return lower.endsWith(norm.substring(norm.indexOf('*.') + 1));
      }
      return false;
    });
  }

  private postToParent(type: string, payload: any): void {
    if (window.parent === window) return;
    window.parent.postMessage({ source: 'corvia-embed', type, payload }, this.parentOrigin);
  }

  private getOrCreateSessionId(prefix: string): string {
    const k = `${prefix}_session`;
    let existing = localStorage.getItem(k);
    if (!existing) {
      existing = 'vis_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(k, existing);
    }
    return existing;
  }

  trackById(_: number, m: EmbedMessage): string {
    return m.id;
  }
}

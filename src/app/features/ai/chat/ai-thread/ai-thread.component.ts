import {
  Component, OnInit, OnDestroy, AfterViewChecked,
  ViewChild, ElementRef, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl, Validators } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Subject, combineLatest } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { AiChatService } from '../../services/ai-chat.service';
import { AiService } from '../../services/ai.service';
import { VoiceRecognitionService } from '../../services/voice-recognition.service';
import { AuthService } from '../../../../core/services/auth.service';
import { AiUiMessage, AiChatMode, AiModelOption, McpStatusResponse } from '../../models/ai.models';
import { AgentDto } from '../../../agents/models/agent.models';
import { ToolIndicatorComponent } from '../tool-indicator/tool-indicator.component';
import { MarkdownPipe } from '../../../../core/pipes/markdown.pipe';
import { McpStatusDialogComponent } from '../mcp-status-dialog/mcp-status-dialog.component';

@Component({
  selector: 'app-ai-thread',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    MatIconModule,
    MatTooltipModule,
    MatMenuModule,
    MatDialogModule,
    ToolIndicatorComponent,
    MarkdownPipe
  ],
  templateUrl: './ai-thread.component.html',
  styleUrls: ['./ai-thread.component.scss'],
})
export class AiThreadComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('messageList') messageList!: ElementRef<HTMLDivElement>;

  messages: AiUiMessage[] = [];
  streaming = false;
  currentMode: AiChatMode = 'GENERAL_CHAT';
  inputControl = new FormControl('', [Validators.required]);

  availableModels: AiModelOption[] = [];
  selectedModel: AiModelOption | null = null;

  availableAgents: AgentDto[] = [];
  selectedAgent: AgentDto | null = null;

  // MCP Microservices & Tool Discovery
  mcpStatus: McpStatusResponse | null = null;
  mcpLoading = false;

  // Voice Command / Speech-to-Text
  isListening = false;
  voiceSupported = false;
  private voiceBaseText = '';

  quickActions = [
    { label: 'Workspace members', prompt: 'Show all users and members in this workspace', category: 'Users', icon: 'people' },
    { label: 'Search users', prompt: 'Search for user with email or name', category: 'Users', icon: 'person_search' },
    { label: 'Workspace roles', prompt: 'List all user roles and permissions in this workspace', category: 'Users', icon: 'admin_panel_settings' },
    { label: 'Recent notifications', prompt: 'Show my latest notifications', category: 'Alerts', icon: 'notifications' },
    { label: 'Unread alerts', prompt: 'How many unread notifications do I have?', category: 'Alerts', icon: 'mark_chat_unread' },
    { label: 'List forms', prompt: 'List all forms in this workspace', category: 'Forms', icon: 'description' },
    { label: 'Explore spaces', prompt: 'List all spaces in this workspace', category: 'Forms', icon: 'folder' },
    { label: 'Form records', prompt: 'Show recent records submitted across forms', category: 'Records', icon: 'dataset' },
    { label: 'URL shortener stats', prompt: 'Show URL shortener statistics and total clicks', category: 'Links', icon: 'analytics' },
    { label: 'Shortened links', prompt: 'List all shortened URLs in the workspace', category: 'Links', icon: 'link' },
  ];

  private shouldScroll = false;
  private destroy$ = new Subject<void>();

  constructor(
    public chatService: AiChatService,
    private aiService: AiService,
    public voiceService: VoiceRecognitionService,
    private authService: AuthService,
    private dialog: MatDialog,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.voiceSupported = this.voiceService.isSupported();

    this.voiceService.isListening$
      .pipe(takeUntil(this.destroy$))
      .subscribe(listening => {
        this.isListening = listening;
        this.cdr.markForCheck();
      });

    this.voiceService.text$
      .pipe(takeUntil(this.destroy$))
      .subscribe(res => {
        const separator = this.voiceBaseText && !this.voiceBaseText.endsWith(' ') ? ' ' : '';
        const full = (this.voiceBaseText + separator + res.transcript).trim();
        this.inputControl.setValue(full);
        this.cdr.markForCheck();
      });
    // This route decides the mode (see route `data.mode` in ai.routes.ts) —
    // /ai/chat is always GENERAL_CHAT, /ai/assistant is always ASSISTANT.
    // There is no in-page toggle anymore, so entering the route is the only
    // way the mode changes.
    combineLatest([this.route.data, this.route.paramMap])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([data, params]) => {
        const routeMode = (data['mode'] as AiChatMode) ?? 'GENERAL_CHAT';
        const convId = params.get('conversationId');

        if (convId) {
          // Opening a specific past conversation from history.
          this.chatService.setMode(routeMode);
          if (convId !== this.chatService['_activeConvId$']?.value) {
            this.chatService.loadConversation(convId);
          }
        } else if (this.chatService.currentMode !== routeMode) {
          // Landed on the bare /chat or /assistant route with a different
          // mode already active (e.g. switched tabs) — start fresh so old
          // messages from the other surface don't linger.
          this.chatService.setMode(routeMode);
          this.chatService.startNewConversation();
        }
      });

    this.chatService.messages$.pipe(takeUntil(this.destroy$)).subscribe(msgs => {
      const hadNew = msgs.length > this.messages.length;
      this.messages = msgs;
      if (hadNew) this.shouldScroll = true;
      this.cdr.markForCheck();
    });

    this.chatService.streaming$.pipe(takeUntil(this.destroy$)).subscribe(s => {
      this.streaming = s;
      this.shouldScroll = true;
      this.cdr.markForCheck();
    });

    this.chatService.mode$.pipe(takeUntil(this.destroy$)).subscribe(m => {
      this.currentMode = m;
      if (m === 'ASSISTANT' && !this.mcpStatus && !this.mcpLoading) {
        this.loadMcpStatus();
      }
      this.cdr.markForCheck();
    });

    this.chatService.availableModels$.pipe(takeUntil(this.destroy$)).subscribe(models => {
      this.availableModels = models;
      this.cdr.markForCheck();
    });

    this.chatService.selectedModel$.pipe(takeUntil(this.destroy$)).subscribe(model => {
      this.selectedModel = model;
      this.cdr.markForCheck();
    });

    this.chatService.availableAgents$.pipe(takeUntil(this.destroy$)).subscribe(agents => {
      this.availableAgents = agents;
      this.cdr.markForCheck();
    });

    this.chatService.selectedAgent$.pipe(takeUntil(this.destroy$)).subscribe(agent => {
      this.selectedAgent = agent;
      this.cdr.markForCheck();
    });

    // Proactively fetch MCP tools if already in ASSISTANT mode
    if (this.currentMode === 'ASSISTANT') {
      this.loadMcpStatus();
      this.chatService.loadAvailableAgents();
    }
  }

  onSelectAgent(agent: AgentDto | null): void {
    this.chatService.selectAgent(agent, true);
  }

  loadMcpStatus(): void {
    this.mcpLoading = true;
    this.aiService.getMcpStatus().pipe(takeUntil(this.destroy$)).subscribe({
      next: (status) => {
        this.mcpStatus = status;
        this.mcpLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.mcpLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  openMcpModal(): void {
    const dialogRef = this.dialog.open(McpStatusDialogComponent, {
      width: '740px',
      maxWidth: '94vw',
      maxHeight: '88vh',
      panelClass: 'mcp-dialog-panel',
      data: { initialStatus: this.mcpStatus }
    });

    dialogRef.afterClosed().subscribe((prompt?: string) => {
      if (prompt) {
        this.applyQuickAction(prompt);
      }
    });
  }

  applyQuickAction(prompt: string): void {
    this.inputControl.setValue(prompt);
    this.send();
  }

  get isAdmin(): boolean {
    const role = this.authService.currentUser?.role?.toUpperCase();
    return role === 'ADMIN' || role === 'SUPER_ADMIN';
  }

  ngAfterViewChecked(): void {
    if (this.shouldScroll) {
      this.scrollToBottom();
      this.shouldScroll = false;
    }
  }

  ngOnDestroy(): void {
    if (this.isListening) {
      this.voiceService.stop();
    }
    this.destroy$.next();
    this.destroy$.complete();
  }

  toggleVoiceRecording(): void {
    if (this.isListening) {
      this.voiceService.stop();
    } else {
      this.voiceBaseText = (this.inputControl.value ?? '').trim();
      this.voiceService.start();
    }
  }

  stopVoiceAndSend(): void {
    this.voiceService.stop();
    this.send();
  }

  async send(): Promise<void> {
    if (this.isListening) {
      this.voiceService.stop();
    }
    const text = (this.inputControl.value ?? '').trim();
    if (!text || this.streaming) return;
    this.inputControl.reset();
    this.voiceBaseText = '';
    this.shouldScroll = true;
    await this.chatService.send(text);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  stop(): void {
    if (this.isListening) {
      this.voiceService.stop();
    }
    this.chatService.stopStreaming();
  }

  newChat(): void {
    this.chatService.startNewConversation();
    this.inputControl.reset();
  }

  private scrollToBottom(): void {
    try {
      const el = this.messageList?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    } catch { /* ignore */ }
  }

  get canSend(): boolean {
    return !!this.inputControl.value?.trim() && !this.streaming;
  }

  get conversationTotalTokens(): number {
    return this.messages.reduce((sum, m) => sum + (m.totalTokens || 0), 0);
  }

  get conversationPromptTokens(): number {
    return this.messages.reduce((sum, m) => sum + (m.promptTokens || 0), 0);
  }

  get conversationCompletionTokens(): number {
    return this.messages.reduce((sum, m) => sum + (m.completionTokens || 0), 0);
  }

  formatTime(d: Date): string {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  modeLabel(mode: AiChatMode): string {
    return { ASSISTANT: 'Assistant', KNOWLEDGE_QA: 'Knowledge', GENERAL_CHAT: 'Chat' }[mode];
  }

  modeIcon(mode: AiChatMode): string {
    return { ASSISTANT: 'smart_toy', KNOWLEDGE_QA: 'menu_book', GENERAL_CHAT: 'chat_bubble_outline' }[mode];
  }

  /** Short capability hint shown next to the mode label in the header. */
  modeDescription(mode: AiChatMode): string {
    return {
      ASSISTANT: 'Can access your workspace data',
      KNOWLEDGE_QA: 'Answers from your authorized knowledge base',
      GENERAL_CHAT: 'No workspace data access',
    }[mode];
  }

  onSelectModel(model: AiModelOption): void {
    this.chatService.selectModel(model);
  }

  modelIcon(model: AiModelOption | null): string {
    if (!model) return 'smart_toy';
    if (model.local) {
      const id = model.id.toLowerCase();
      if (id.includes('llama')) return 'bolt';
      if (id.includes('granite')) return 'memory';
      if (id.includes('lfm') || id.includes('liquid')) return 'psychology';
      if (id.includes('qwen')) return 'psychology_alt';
      return 'smart_toy';
    }
    if (model.provider === 'openai') return 'auto_awesome';
    if (model.provider === 'gemini') return 'diamond';
    return 'cloud';
  }

  compactBadge(badge?: string): string {
    if (!badge) return '';
    return badge
      .replace(/^Default\s*•\s*/i, '')
      .replace(/^Fallback\s*•\s*/i, '')
      .replace(/^Cloud\s*•\s*/i, '')
      .trim();
  }

  get localModels(): AiModelOption[] {
    return this.availableModels.filter(m => m.local);
  }

  get cloudModels(): AiModelOption[] {
    return this.availableModels.filter(m => !m.local);
  }

  trackByMsg(_: number, m: AiUiMessage): string { return m.id; }

  hasActiveTool(msg: AiUiMessage): boolean {
    return !!msg.toolCalls?.some(tc => tc.status === 'running');
  }
}

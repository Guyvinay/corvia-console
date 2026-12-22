import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';
import { AiChatService } from '../services/ai-chat.service';
import { AiConversation, AiChatMode } from '../models/ai.models';

type AiSection = 'chat' | 'assistant' | 'knowledge' | 'search';

@Component({
  selector: 'app-ai-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, MatTooltipModule, MatMenuModule],
  templateUrl: './ai-shell.component.html',
  styleUrls: ['./ai-shell.component.scss'],
})
export class AiShellComponent implements OnInit, OnDestroy {
  isCollapsed = false;
  conversations: AiConversation[] = [];
  activeConvId: string | null = null;
  currentMode: AiChatMode = 'GENERAL_CHAT';
  activeSection: AiSection = 'chat';

  private destroy$ = new Subject<void>();

  readonly tabs: { label: string; icon: string; route: string; section: AiSection }[] = [
    { label: 'Chat',      icon: 'chat_bubble_outline', route: './chat',      section: 'chat' },
    { label: 'Assistant', icon: 'smart_toy',           route: './assistant', section: 'assistant' },
    { label: 'Knowledge', icon: 'menu_book',           route: './knowledge', section: 'knowledge' },
    { label: 'Search',    icon: 'manage_search',       route: './search',    section: 'search' },
  ];

  constructor(
    public chatService: AiChatService,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const saved = localStorage.getItem('formix_ai_nav_collapsed');
    if (saved !== null) {
      this.isCollapsed = saved === 'true';
    }

    this.updateActiveSection(this.router.url);
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd), takeUntil(this.destroy$))
      .subscribe(e => {
        this.updateActiveSection(e.urlAfterRedirects);
        this.cdr.markForCheck();
      });

    this.chatService.conversations$
      .pipe(takeUntil(this.destroy$))
      .subscribe(c => { this.conversations = c; this.cdr.markForCheck(); });

    this.chatService.activeConvId$
      .pipe(takeUntil(this.destroy$))
      .subscribe(id => { this.activeConvId = id; this.cdr.markForCheck(); });

    this.chatService.mode$
      .pipe(takeUntil(this.destroy$))
      .subscribe(m => { this.currentMode = m; this.cdr.markForCheck(); });
  }

  toggleCollapse(): void {
    this.isCollapsed = !this.isCollapsed;
    localStorage.setItem('formix_ai_nav_collapsed', String(this.isCollapsed));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private updateActiveSection(url: string): void {
    if (url.startsWith('/ai/assistant')) this.activeSection = 'assistant';
    else if (url.startsWith('/ai/knowledge') || url.startsWith('/ai/documents')) this.activeSection = 'knowledge';
    else if (url.startsWith('/ai/search')) this.activeSection = 'search';
    else this.activeSection = 'chat';
  }

  get showRecent(): boolean {
    return this.activeSection !== 'search';
  }

  get recentConversations(): AiConversation[] {
    const wantMode: AiChatMode =
      this.activeSection === 'assistant' ? 'ASSISTANT'
      : this.activeSection === 'knowledge' ? 'KNOWLEDGE_QA'
      : 'GENERAL_CHAT';
    return this.conversations.filter(c => (c.mode ?? 'GENERAL_CHAT') === wantMode);
  }

  get recentLabel(): string {
    return {
      chat: 'Recent chats',
      assistant: 'Recent assistant chats',
      knowledge: 'Knowledge Q&A history',
      search: '',
    }[this.activeSection];
  }

  onHeaderAction(): void {
    this.newChat();
  }

  newChat(): void {
    const routeMap: Record<AiSection, { route: string; mode: AiChatMode }> = {
      assistant: { route: '/ai/assistant', mode: 'ASSISTANT' },
      knowledge: { route: '/ai/knowledge', mode: 'KNOWLEDGE_QA' },
      chat:      { route: '/ai/chat',      mode: 'GENERAL_CHAT' },
      search:    { route: '/ai/chat',      mode: 'GENERAL_CHAT' },
    };
    const target = routeMap[this.activeSection];
    this.chatService.startNewConversation();
    this.chatService.setMode(target.mode);
    this.router.navigate([target.route]);
  }

  openConversation(conv: AiConversation): void {
    const mode: AiChatMode = conv.mode ?? 'GENERAL_CHAT';
    const base = mode === 'ASSISTANT'
      ? '/ai/assistant'
      : mode === 'KNOWLEDGE_QA'
        ? '/ai/knowledge'
        : '/ai/chat';
    this.chatService.setMode(mode);
    this.chatService.loadConversation(conv.id);
    this.router.navigate([base, conv.id]);
  }

  convIcon(conv: AiConversation): string {
    if (conv.mode === 'ASSISTANT') return 'smart_toy';
    if (conv.mode === 'KNOWLEDGE_QA') return 'menu_book';
    return 'chat_bubble_outline';
  }

  deleteConversation(event: MouseEvent, id: string): void {
    event.stopPropagation();
    this.chatService.deleteConversation(id);
  }

  formatDate(dateStr: string): string {
    const d = new Date(dateStr);
    const now = new Date();
    const diff = (now.getTime() - d.getTime()) / 86400000;
    if (diff < 1) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (diff < 7) return d.toLocaleDateString([], { weekday: 'short' });
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
}

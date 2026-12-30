import {
  Component, OnInit, OnDestroy, AfterViewChecked,
  ViewChild, ElementRef, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Subject, forkJoin, interval } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { AiService } from '../../services/ai.service';
import { AiChatService } from '../../services/ai-chat.service';
import {
  AiModelOption, AiUiMessage, Citation, EmbedStatus,
  KbCollection, KbDocument, KbDocumentStatus,
} from '../../models/ai.models';
import { MarkdownPipe } from '../../../../core/pipes/markdown.pipe';
import { CollectionDialogComponent } from '../collection-dialog/collection-dialog.component';
import { DocumentDialogComponent } from '../document-dialog/document-dialog.component';
import { ChunkExplorerComponent } from '../chunk-explorer/chunk-explorer.component';

@Component({
  selector: 'app-knowledge-workspace',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    MatIconModule,
    MatTooltipModule,
    MatMenuModule,
    MatDialogModule,
    MarkdownPipe,
    ChunkExplorerComponent,
  ],
  templateUrl: './knowledge-workspace.component.html',
  styleUrls: ['./knowledge-workspace.component.scss'],
})
export class KnowledgeWorkspaceComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('messageList') messageList?: ElementRef<HTMLDivElement>;

  activeTab: 'ask' | 'library' = 'ask';
  libraryOnly = false;

  // Data
  collections: KbCollection[] = [];
  documents: KbDocument[] = [];
  messages: AiUiMessage[] = [];

  // Ask state
  selectedScopeCollectionIds: string[] = [];
  activeCitation: Citation | null = null;
  inputControl = new FormControl('', [Validators.required]);
  streaming = false;

  // Library state
  libraryCollectionId: string | null = null;
  librarySearch = new FormControl('');
  libraryStatusFilter: 'ALL' | KbDocumentStatus = 'ALL';
  inspectedDocument: KbDocument | null = null;
  uploading = false;
  isDragOver = false;

  // Models
  availableModels: AiModelOption[] = [];
  selectedModel: AiModelOption | null = null;

  private shouldScroll = false;
  private destroy$ = new Subject<void>();
  private pollDestroy$ = new Subject<void>();

  constructor(
    private aiService: AiService,
    public chatService: AiChatService,
    private dialog: MatDialog,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.libraryOnly = !!this.route.snapshot.data['libraryOnly'];
    if (this.libraryOnly) {
      this.activeTab = 'library';
    } else {
      this.chatService.setMode('KNOWLEDGE_QA');
    }

    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe(params => {
      if (this.libraryOnly) {
        this.activeTab = 'library';
        return;
      }
      const convId = params.get('conversationId');
      if (convId) {
        this.activeTab = 'ask';
        if (convId !== this.chatService['_activeConvId$']?.value) {
          this.chatService.loadConversation(convId);
        }
      } else if (this.chatService['_activeConvId$']?.value) {
        this.chatService.startNewConversation();
      }
    });

    this.chatService.messages$.pipe(takeUntil(this.destroy$)).subscribe(msgs => {
      this.messages = msgs;
      this.shouldScroll = true;
      this.cdr.markForCheck();
    });

    this.chatService.streaming$.pipe(takeUntil(this.destroy$)).subscribe(s => {
      this.streaming = s;
      this.shouldScroll = true;
      this.cdr.markForCheck();
    });

    this.chatService.availableModels$.pipe(takeUntil(this.destroy$)).subscribe(models => {
      this.availableModels = models;
      this.cdr.markForCheck();
    });

    this.chatService.selectedModel$.pipe(takeUntil(this.destroy$)).subscribe(m => {
      this.selectedModel = m;
      this.cdr.markForCheck();
    });

    this.librarySearch.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.cdr.markForCheck();
    });

    this.loadKnowledgeData();
  }

  ngAfterViewChecked(): void {
    if (this.shouldScroll && this.messageList) {
      this.messageList.nativeElement.scrollTop = this.messageList.nativeElement.scrollHeight;
      this.shouldScroll = false;
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.pollDestroy$.next();
    this.pollDestroy$.complete();
  }

  // ── Data Loading & Fast Polling ──────────────────────────────────────────

  loadKnowledgeData(): void {
    forkJoin({
      collections: this.aiService.listCollections(),
      documents: this.aiService.listDocuments(),
    }).subscribe({
      next: ({ collections, documents }) => {
        this.collections = collections;
        this.documents = documents;
        this.startPollingIfNeeded();
        this.cdr.markForCheck();
      },
    });
  }

  private startPollingIfNeeded(): void {
    this.pollDestroy$.next();
    const hasPending = this.documents.some(d => d.embedStatus === 'PENDING' || d.embedStatus === 'PROCESSING');
    if (!hasPending) return;

    interval(2500)
      .pipe(takeUntil(this.pollDestroy$), takeUntil(this.destroy$))
      .subscribe(() => {
        this.aiService.listDocuments().subscribe(docs => {
          this.documents = docs;
          this.cdr.markForCheck();
          if (!docs.some(d => d.embedStatus === 'PENDING' || d.embedStatus === 'PROCESSING')) {
            this.pollDestroy$.next();
          }
        });
      });
  }

  // ── Ask Knowledge (Q&A) ──────────────────────────────────────────────────

  toggleScopeCollection(collectionId: string): void {
    if (this.selectedScopeCollectionIds.includes(collectionId)) {
      this.selectedScopeCollectionIds = this.selectedScopeCollectionIds.filter(id => id !== collectionId);
    } else {
      this.selectedScopeCollectionIds = [...this.selectedScopeCollectionIds, collectionId];
    }
    this.chatService.setKnowledgeScope(this.selectedScopeCollectionIds);
  }

  clearScope(): void {
    this.selectedScopeCollectionIds = [];
    this.chatService.setKnowledgeScope([]);
  }

  async send(): Promise<void> {
    const text = (this.inputControl.value ?? '').trim();
    if (!text || this.streaming) return;
    this.inputControl.reset();
    this.chatService.setMode('KNOWLEDGE_QA');
    this.chatService.setKnowledgeScope(this.selectedScopeCollectionIds);
    await this.chatService.send(text);
  }

  applyPrompt(prompt: string): void {
    this.inputControl.setValue(prompt);
    this.send();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  newChat(): void {
    this.activeCitation = null;
    this.chatService.startNewConversation();
    this.chatService.setMode('KNOWLEDGE_QA');
    this.router.navigate(['/ai/knowledge']);
  }

  openCitation(citation: Citation): void {
    this.activeCitation = citation;
  }

  closeCitation(): void {
    this.activeCitation = null;
  }

  // ── Library: Collections ─────────────────────────────────────────────────

  openCollectionDialog(collection?: KbCollection): void {
    const ref = this.dialog.open(CollectionDialogComponent, {
      panelClass: 'ff-dialog',
      data: { collection },
    });
    ref.afterClosed().subscribe(result => {
      if (!result) return;
      const obs = collection
        ? this.aiService.updateCollection(collection.id, result)
        : this.aiService.createCollection(result);
      obs.subscribe(() => this.loadKnowledgeData());
    });
  }

  deleteCollection(event: MouseEvent, col: KbCollection): void {
    event.stopPropagation();
    if (!confirm(`Delete collection "${col.name}"?`)) return;
    this.aiService.deleteCollection(col.id).subscribe(() => {
      if (this.libraryCollectionId === col.id) this.libraryCollectionId = null;
      this.loadKnowledgeData();
    });
  }

  // ── Library: Documents ───────────────────────────────────────────────────

  openUploadDialog(initialFiles?: File[]): void {
    const ref = this.dialog.open(DocumentDialogComponent, {
      panelClass: 'ff-dialog',
      data: {
        mode: 'upload',
        collections: this.collections,
        defaultCollectionId: this.libraryCollectionId ?? undefined,
        initialFiles,
      },
    });
    ref.afterClosed().subscribe(result => {
      if (!result?.files?.length) return;
      this.uploadFilesFromDialog(result);
    });
  }

  onLibraryDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = false;
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length) this.openUploadDialog(files);
  }

  private uploadFilesFromDialog(result: any): void {
    const files: File[] = result.files;
    this.uploading = true;
    let remaining = files.length;

    files.forEach(file => {
      const fd = new FormData();
      fd.append('file', file);
      if (result.collectionId) fd.append('collectionId', result.collectionId);
      if (result.title && files.length === 1) fd.append('title', result.title);
      if (result.status) fd.append('status', result.status);
      fd.append('inheritCollectionAcl', String(result.inheritCollectionAcl));
      if (result.visibility) fd.append('visibility', result.visibility);
      (result.allowedRoles ?? []).forEach((r: string) => fd.append('allowedRoles', r));
      (result.allowedGroups ?? []).forEach((g: string) => fd.append('allowedGroups', g));
      (result.allowedUsers ?? []).forEach((u: string) => fd.append('allowedUsers', u));
      (result.tags ?? []).forEach((t: string) => fd.append('tags', t));

      this.aiService.uploadDocument(fd).subscribe({
        next: () => {
          remaining--;
          if (remaining === 0) {
            this.uploading = false;
            this.loadKnowledgeData();
          }
        },
        error: () => {
          remaining--;
          if (remaining === 0) this.uploading = false;
          this.cdr.markForCheck();
        },
      });
    });
  }

  openEditDocumentDialog(doc: KbDocument): void {
    const ref = this.dialog.open(DocumentDialogComponent, {
      panelClass: 'ff-dialog',
      data: { mode: 'edit', collections: this.collections, document: doc },
    });
    ref.afterClosed().subscribe(result => {
      if (!result) return;
      this.aiService.updateDocument(doc.id, {
        title: result.title,
        collectionId: result.collectionId,
        status: result.status,
        inheritCollectionAcl: result.inheritCollectionAcl,
        visibility: result.visibility,
        allowedRoles: result.allowedRoles,
        allowedGroups: result.allowedGroups,
        allowedUsers: result.allowedUsers,
        tags: result.tags,
      }).subscribe(() => this.loadKnowledgeData());
    });
  }

  togglePublish(doc: KbDocument): void {
    const nextStatus: KbDocumentStatus = doc.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    this.aiService.updateDocument(doc.id, { status: nextStatus }).subscribe(() => this.loadKnowledgeData());
  }

  reindexDocument(doc: KbDocument): void {
    if (!confirm(`Re-index "${doc.title}" from the original file? Any manual chunk edits will be overwritten.`)) return;
    this.aiService.reindexDocument(doc.id).subscribe(() => this.loadKnowledgeData());
  }

  selectLibraryCollection(collectionId: string | null): void {
    this.libraryCollectionId = collectionId;
    this.inspectedDocument = null;
  }

  inspectChunks(doc: KbDocument): void {
    this.inspectedDocument = doc;
  }

  downloadDocument(docId: string, filename?: string): void {
    this.aiService.downloadDocument(docId).subscribe(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || 'document';
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  deleteDocument(doc: KbDocument): void {
    if (!confirm(`Delete "${doc.title}"? This removes the file and its vector chunks.`)) return;
    this.aiService.deleteDocument(doc.id).subscribe(() => this.loadKnowledgeData());
  }

  // ── Filtering & Helpers ──────────────────────────────────────────────────

  get filteredDocuments(): KbDocument[] {
    const q = (this.librarySearch.value ?? '').trim().toLowerCase();
    return this.documents.filter(d => {
      if (this.libraryCollectionId && d.collectionId !== this.libraryCollectionId) return false;
      if (this.libraryStatusFilter !== 'ALL' && d.status !== this.libraryStatusFilter) return false;
      if (q) {
        const hay = `${d.title} ${d.originalFilename} ${d.collectionName ?? ''} ${(d.tags ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  get readyDocCount(): number {
    return this.documents.filter(d => d.embedStatus === 'DONE' && d.status === 'PUBLISHED').length;
  }

  get processingDocs(): KbDocument[] {
    return this.documents.filter(d => d.embedStatus === 'PENDING' || d.embedStatus === 'PROCESSING');
  }

  get overallEmbedProgress(): number {
    const active = this.processingDocs;
    if (!active.length) return 100;
    const total = active.reduce((s, d) => s + (d.totalChunks ?? 0), 0);
    const done = active.reduce((s, d) => s + (d.chunkCount ?? 0), 0);
    return total > 0 ? Math.min(99, Math.round((done * 100) / total)) : 0;
  }

  progressLabel(doc: KbDocument): string {
    if (doc.embedStatus === 'PENDING') return 'Queued…';
    if (!doc.totalChunks) return 'Extracting text…';
    return `${doc.chunkCount ?? 0}/${doc.totalChunks} chunks (${doc.embedProgress ?? 0}%)`;
  }

  get localModels(): AiModelOption[] { return this.availableModels.filter(m => m.local); }
  get cloudModels(): AiModelOption[] { return this.availableModels.filter(m => !m.local); }

  onSelectModel(m: AiModelOption): void { this.chatService.selectModel(m); }

  modelIcon(m: AiModelOption | null): string {
    if (!m) return 'memory';
    if (m.provider === 'gemini') return 'auto_awesome';
    if (m.provider === 'openai') return 'bolt';
    if (m.provider === 'anthropic') return 'psychology';
    return 'memory';
  }

  get totalTokens(): number {
    return this.messages.reduce((sum, m) => sum + (m.totalTokens ?? 0), 0);
  }

  fileExtension(name: string): string {
    const idx = name?.lastIndexOf('.') ?? -1;
    return idx >= 0 ? name.substring(idx + 1).toUpperCase() : 'FILE';
  }

  visibilityLabel(col: { visibility: string; allowedRoles?: string[]; allowedGroups?: string[]; allowedUsers?: string[]; inheritCollectionAcl?: boolean }): string {
    if ('inheritCollectionAcl' in col && col.inheritCollectionAcl) return 'Inherits Collection';
    if (col.visibility === 'TENANT_PUBLIC') return 'Workspace Public';
    if (col.visibility === 'PRIVATE') return 'Private';
    const r = col.allowedRoles?.length ?? 0;
    const g = col.allowedGroups?.length ?? 0;
    const u = col.allowedUsers?.length ?? 0;
    const parts = [];
    if (r) parts.push(`${r} role${r > 1 ? 's' : ''}`);
    if (g) parts.push(`${g} group${g > 1 ? 's' : ''}`);
    if (u) parts.push(`${u} user${u > 1 ? 's' : ''}`);
    return parts.length ? parts.join(' · ') : 'Restricted';
  }

  visibilityIcon(vis: string): string {
    if (vis === 'TENANT_PUBLIC') return 'public';
    if (vis === 'RESTRICTED') return 'admin_panel_settings';
    return 'lock';
  }

  embedIcon(status: EmbedStatus): string {
    return { PENDING: 'schedule', PROCESSING: 'sync', DONE: 'check_circle', FAILED: 'error' }[status] ?? 'help';
  }

  formatSize(bytes?: number): string {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  formatTime(d: Date): string {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}

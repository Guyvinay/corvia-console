import {
  Component, Input, Output, EventEmitter,
  OnInit, OnChanges, OnDestroy, SimpleChanges, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';

import { AiService } from '../../services/ai.service';
import { KbChunk, KbDocument } from '../../models/ai.models';

@Component({
  selector: 'app-chunk-explorer',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatIconModule, MatTooltipModule],
  templateUrl: './chunk-explorer.component.html',
  styleUrls: ['./chunk-explorer.component.scss'],
})
export class ChunkExplorerComponent implements OnInit, OnChanges, OnDestroy {
  @Input({ required: true }) document!: KbDocument;
  @Output() close = new EventEmitter<void>();
  @Output() chunksChanged = new EventEmitter<void>();

  searchControl = new FormControl('');
  chunks: KbChunk[] = [];
  totalChunks = 0;
  page = 0;
  readonly size = 20;
  searchMode = false;
  loading = false;

  editingChunkId: string | null = null;
  editTextControl = new FormControl('');
  editSectionControl = new FormControl('');
  savingChunkId: string | null = null;

  private destroy$ = new Subject<void>();

  constructor(private aiService: AiService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.searchControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => {
        this.page = 0;
        this.loadChunks();
      });

    this.loadChunks();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['document'] && !changes['document'].firstChange) {
      this.page = 0;
      this.editingChunkId = null;
      this.searchControl.setValue('', { emitEvent: false });
      this.loadChunks();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadChunks(): void {
    if (!this.document?.id) return;
    this.loading = true;
    const q = this.searchControl.value ?? '';
    this.aiService.getDocumentChunks(this.document.id, q, this.page, this.size).subscribe({
      next: res => {
        this.chunks = res.chunks;
        this.totalChunks = res.totalChunks;
        this.searchMode = res.searchMode;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  clearSearch(): void {
    this.searchControl.setValue('');
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalChunks / this.size));
  }

  prevPage(): void {
    if (this.page > 0) {
      this.page--;
      this.loadChunks();
    }
  }

  nextPage(): void {
    if (this.page + 1 < this.totalPages) {
      this.page++;
      this.loadChunks();
    }
  }

  startEdit(chunk: KbChunk): void {
    this.editingChunkId = chunk.id;
    this.editTextControl.setValue(chunk.chunkText);
    this.editSectionControl.setValue(chunk.sectionTitle ?? '');
  }

  cancelEdit(): void {
    this.editingChunkId = null;
  }

  saveChunk(chunk: KbChunk): void {
    const text = (this.editTextControl.value ?? '').trim();
    if (!text || this.savingChunkId) return;

    this.savingChunkId = chunk.id;
    this.aiService.updateDocumentChunk(this.document.id, chunk.id, {
      chunkText: text,
      sectionTitle: (this.editSectionControl.value ?? '').trim() || undefined,
    }).subscribe({
      next: updated => {
        this.chunks = this.chunks.map(c => c.id === chunk.id ? { ...updated, score: c.score } : c);
        this.editingChunkId = null;
        this.savingChunkId = null;
        this.cdr.markForCheck();
      },
      error: () => {
        this.savingChunkId = null;
        this.cdr.markForCheck();
      },
    });
  }

  deleteChunk(chunk: KbChunk): void {
    if (!confirm(`Delete Chunk #${chunk.chunkIndex + 1}? It will no longer be searchable.`)) return;
    this.aiService.deleteDocumentChunk(this.document.id, chunk.id).subscribe(() => {
      this.chunks = this.chunks.filter(c => c.id !== chunk.id);
      this.totalChunks = Math.max(0, this.totalChunks - 1);
      this.chunksChanged.emit();
      this.cdr.markForCheck();
    });
  }
}

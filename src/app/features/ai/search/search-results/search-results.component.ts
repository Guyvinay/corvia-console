import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, takeUntil, catchError } from 'rxjs/operators';
import { of } from 'rxjs';
import { AiService } from '../../services/ai.service';
import { SearchResult } from '../../models/ai.models';

@Component({
  selector: 'app-search-results',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './search-results.component.html',
  styleUrls: ['./search-results.component.scss'],
})
export class SearchResultsComponent implements OnInit, OnDestroy {
  searchControl = new FormControl('');
  results: SearchResult[] = [];
  loading = false;
  searchTimeMs = 0;
  searched = false;
  activeTypes: string[] = [];

  readonly entityTypes = [
    { value: 'BLOG_POST',  label: 'Blog Posts', icon: 'edit_note' },
    { value: 'RECORD',     label: 'Records',    icon: 'table_rows' },
    { value: 'AUDIT_LOG',  label: 'Audit Logs', icon: 'manage_search' },
    { value: 'DOCUMENT',   label: 'Documents',  icon: 'description' },
  ];

  private destroy$ = new Subject<void>();

  constructor(private aiService: AiService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.searchControl.valueChanges.pipe(
      takeUntil(this.destroy$),
      debounceTime(400),
      distinctUntilChanged(),
      switchMap(q => {
        if (!q || q.trim().length < 2) {
          this.results = [];
          this.searched = false;
          return of(null);
        }
        this.loading = true;
        this.cdr.markForCheck();
        return this.aiService.search(
          q.trim(),
          this.activeTypes.length ? this.activeTypes : undefined,
          undefined,
          20
        ).pipe(catchError(() => of(null)));
      }),
    ).subscribe(resp => {
      this.loading = false;
      if (resp) {
        this.results = resp.results;
        this.searchTimeMs = resp.searchTimeMs;
        this.searched = true;
      }
      this.cdr.markForCheck();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  toggleType(type: string): void {
    if (this.activeTypes.includes(type)) {
      this.activeTypes = this.activeTypes.filter(t => t !== type);
    } else {
      this.activeTypes = [...this.activeTypes, type];
    }
    // Re-trigger search
    const v = this.searchControl.value;
    this.searchControl.setValue(v + ' ', { emitEvent: false });
    this.searchControl.setValue(v ?? '', { emitEvent: true });
  }

  entityIcon(type: string): string {
    return this.entityTypes.find(e => e.value === type)?.icon ?? 'article';
  }

  entityLabel(type: string): string {
    return this.entityTypes.find(e => e.value === type)?.label ?? type;
  }

  similarityPercent(s: number): number {
    return Math.round(s * 100);
  }

  similarityClass(s: number): string {
    if (s > 0.8) return 'high';
    if (s > 0.6) return 'med';
    return 'low';
  }
}

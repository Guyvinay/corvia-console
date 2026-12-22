import { Injectable, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, catchError, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { ThemeConfig, DEFAULT_THEME } from '../models/theme.models';

@Injectable({ providedIn: 'root' })
export class ThemeService implements OnDestroy {

  // Base URL — lives in the auth-server alongside tenant management
  private readonly base = `${environment.authUrl}/api/v1.0/themes`;

  private _theme$ = new BehaviorSubject<ThemeConfig | null>(null);
  readonly theme$ = this._theme$.asObservable();

  constructor(
    private http: HttpClient,
    private authService: AuthService,
  ) {}

  // ── Bootstrap ─────────────────────────────────────────────────────────────

  /**
   * Call once from app initializer or shell component.
   * Fetches tenant theme from API and applies to :root CSS variables.
   */
  init(): void {
    const tenantId = this.authService.currentUser?.tenant?.tenantId;
    if (!tenantId) {
      this.applyTheme({ tenantId: '', ...DEFAULT_THEME });
      return;
    }
    this.loadTheme(tenantId).subscribe();
  }

  // ── API Methods ───────────────────────────────────────────────────────────

  loadTheme(tenantId: string): Observable<ThemeConfig> {
    return this.http.get<ThemeConfig>(`${this.base}`).pipe(
      tap(theme => {
        this._theme$.next(theme);
        this.applyTheme(theme);
      }),
      catchError(() => {
        // Fallback to defaults if no theme saved yet
        const fallback: ThemeConfig = { tenantId, ...DEFAULT_THEME };
        this._theme$.next(fallback);
        this.applyTheme(fallback);
        return of(fallback);
      }),
    );
  }

  saveTheme(config: ThemeConfig): Observable<ThemeConfig> {
    return this.http.put<ThemeConfig>(`${this.base}`, config).pipe(
      tap(saved => {
        this._theme$.next(saved);
        this.applyTheme(saved);
      }),
    );
  }

  resetTheme(tenantId: string): Observable<ThemeConfig> {
    return this.http.delete<ThemeConfig>(`${this.base}`).pipe(
      tap(reset => {
        this._theme$.next(reset);
        this.applyTheme(reset);
      }),
      catchError(() => {
        const fallback: ThemeConfig = { tenantId, ...DEFAULT_THEME };
        this._theme$.next(fallback);
        this.applyTheme(fallback);
        return of(fallback);
      }),
    );
  }

  // ── Current snapshot ──────────────────────────────────────────────────────

  get currentTheme(): ThemeConfig | null {
    return this._theme$.value;
  }

  // ── CSS Variable Application ──────────────────────────────────────────────

  /**
   * Applies theme config to :root CSS custom properties.
   * All Corvia components use var(--ff-*) so this cascades everywhere.
   */
  applyTheme(config: Partial<ThemeConfig>): void {
    const root = document.documentElement;

    if (config.backgroundColor)    root.style.setProperty('--ff-bg',              config.backgroundColor);
    if (config.surfaceColor)       root.style.setProperty('--ff-surface',          config.surfaceColor);
    if (config.textPrimaryColor)   root.style.setProperty('--ff-text-primary',     config.textPrimaryColor);
    if (config.textSecondaryColor) root.style.setProperty('--ff-text-secondary',   config.textSecondaryColor);
    if (config.accentColor) {
      root.style.setProperty('--ff-accent',       config.accentColor);
      root.style.setProperty('--ff-accent-hover', this.darken(config.accentColor, 15));
      root.style.setProperty('--ff-accent-light', this.lighten(config.accentColor, 85));
      root.style.setProperty('--ff-accent-ring',  this.lighten(config.accentColor, 50));
    }
    if (config.borderColor) {
      root.style.setProperty('--ff-border',       config.borderColor);
      root.style.setProperty('--ff-border-hover', this.darken(config.borderColor, 10));
    }
    if (config.primaryColor) {
      // Also update .ff-btn.primary background which uses hardcoded #1e1b4b
      root.style.setProperty('--ff-btn-primary-bg',   this.darken(config.primaryColor, 10));
      root.style.setProperty('--ff-btn-primary-text',  '#ffffff');
    }
  }

  // ── Preview (without saving) ──────────────────────────────────────────────

  previewTheme(config: Partial<ThemeConfig>): void {
    this.applyTheme(config);
  }

  revertPreview(): void {
    const current = this._theme$.value;
    if (current) this.applyTheme(current);
  }

  // ── Color Utilities ───────────────────────────────────────────────────────

  /** Darken a hex color by a percentage */
  darken(hex: string, percent: number): string {
    return this.adjustBrightness(hex, -percent);
  }

  /** Lighten a hex color by a percentage */
  lighten(hex: string, percent: number): string {
    return this.adjustBrightness(hex, percent);
  }

  private adjustBrightness(hex: string, percent: number): string {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return hex;
    const r = Math.max(0, Math.min(255, parseInt(clean.substring(0, 2), 16) + Math.round(2.55 * percent)));
    const g = Math.max(0, Math.min(255, parseInt(clean.substring(2, 4), 16) + Math.round(2.55 * percent)));
    const b = Math.max(0, Math.min(255, parseInt(clean.substring(4, 6), 16) + Math.round(2.55 * percent)));
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }

  ngOnDestroy(): void {}
}

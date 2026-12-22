import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, takeUntil } from 'rxjs';
import { ThemeService } from '../../../core/services/theme.service';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeConfig, ThemePresetOption, CustomSavedTheme, THEME_PRESETS, DEFAULT_THEME } from '../../../core/models/theme.models';

interface ColorField {
  key: keyof ThemeConfig;
  label: string;
  description: string;
}

@Component({
  selector: 'app-theme-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatTooltipModule],
  templateUrl: './theme-settings.component.html',
  styleUrls: ['./theme-settings.component.scss'],
})
export class ThemeSettingsComponent implements OnInit, OnDestroy {

  builtInPresets = THEME_PRESETS;
  customSavedThemes: CustomSavedTheme[] = [];
  customThemeNameInput = '';
  showCustomSaveBox = false;

  saving = false;
  saved = false;
  resetting = false;
  hasUnsaved = false;

  draft: ThemeConfig = {
    tenantId: '',
    ...DEFAULT_THEME,
  };

  readonly colorFields: ColorField[] = [
    { key: 'accentColor',       label: 'Accent / Primary',  description: 'Buttons, links, active states, highlights' },
    { key: 'backgroundColor',   label: 'Background',        description: 'Main page background color' },
    { key: 'surfaceColor',      label: 'Surface',           description: 'Cards, panels, modal backgrounds' },
    { key: 'textPrimaryColor',  label: 'Primary Text',      description: 'Headings and main body copy' },
    { key: 'textSecondaryColor',label: 'Secondary Text',    description: 'Labels, captions, muted copy' },
    { key: 'borderColor',       label: 'Border',            description: 'Dividers, input outlines, separators' },
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private themeService: ThemeService,
    private authService: AuthService,
  ) {}

  ngOnInit(): void {
    const tenantId = this.authService.currentUser?.tenant?.tenantId ?? '';
    this.draft.tenantId = tenantId;

    this.loadCustomThemesFromStorage();

    this.themeService.theme$
      .pipe(takeUntil(this.destroy$))
      .subscribe(theme => {
        if (theme) {
          this.draft = { ...theme };
          this.hasUnsaved = false;
        }
      });

    // Load fresh from API
    if (tenantId) {
      this.themeService.loadTheme(tenantId).subscribe();
    }
  }

  loadCustomThemesFromStorage(): void {
    try {
      const stored = localStorage.getItem('formix_custom_saved_themes');
      if (stored) {
        this.customSavedThemes = JSON.parse(stored);
      }
    } catch (e) {
      this.customSavedThemes = [];
    }
  }

  saveCustomThemesToStorage(): void {
    try {
      localStorage.setItem('formix_custom_saved_themes', JSON.stringify(this.customSavedThemes));
    } catch (e) {}
  }

  // ── Preset selection ──────────────────────────────────────────────────────

  selectPreset(preset: ThemePresetOption): void {
    this.draft = {
      ...this.draft,
      ...preset.config,
      preset: preset.key,
    };
    this.hasUnsaved = true;
    this.themeService.previewTheme(this.draft);
  }

  selectCustomSavedTheme(custom: CustomSavedTheme): void {
    this.draft = {
      ...this.draft,
      ...custom.config,
      preset: `custom-${custom.id}`,
      themeName: custom.name
    };
    this.hasUnsaved = true;
    this.themeService.previewTheme(this.draft);
  }

  isActivePreset(key: string): boolean {
    return this.draft.preset === key;
  }

  // ── Save Custom Theme ─────────────────────────────────────────────────────

  saveNewCustomTheme(): void {
    const name = (this.customThemeNameInput || '').trim();
    if (!name) return;

    const newCustom: CustomSavedTheme = {
      id: 'ct_' + Date.now(),
      name,
      config: { ...this.draft, preset: 'custom', themeName: name },
      createdAt: Date.now()
    };

    this.customSavedThemes.push(newCustom);
    this.saveCustomThemesToStorage();

    this.customThemeNameInput = '';
    this.showCustomSaveBox = false;

    this.selectCustomSavedTheme(newCustom);
    this.save();
  }

  deleteCustomTheme(themeId: string, event: Event): void {
    event.stopPropagation();
    this.customSavedThemes = this.customSavedThemes.filter(t => t.id !== themeId);
    this.saveCustomThemesToStorage();
    if (this.draft.preset === `custom-${themeId}`) {
      this.selectPreset(this.builtInPresets[0]);
    }
  }

  // ── Color change ──────────────────────────────────────────────────────────

  onColorChange(field: keyof ThemeConfig, value: string): void {
    (this.draft as any)[field] = value;
    this.draft.preset = 'custom';
    this.hasUnsaved = true;
    this.themeService.previewTheme(this.draft);
  }

  // ── Save ──────────────────────────────────────────────────────────────────

  save(): void {
    if (this.saving) return;
    this.saving = true;

    // Normalize preset for backend serialization if dynamic custom key
    const payload: ThemeConfig = {
      ...this.draft,
      preset: this.draft.preset?.startsWith('custom') ? 'custom' : this.draft.preset
    };

    this.themeService.saveTheme(payload).subscribe({
      next: () => {
        this.saving = false;
        this.saved = true;
        this.hasUnsaved = false;
        setTimeout(() => (this.saved = false), 2500);
      },
      error: () => {
        this.saving = false;
      },
    });
  }

  // ── Reset to defaults ─────────────────────────────────────────────────────

  reset(): void {
    if (this.resetting) return;
    this.resetting = true;
    this.themeService.resetTheme(this.draft.tenantId).subscribe({
      next: () => {
        this.resetting = false;
        this.hasUnsaved = false;
      },
      error: () => {
        this.resetting = false;
      },
    });
  }

  // ── Discard ───────────────────────────────────────────────────────────────

  discard(): void {
    this.themeService.revertPreview();
    const current = this.themeService.currentTheme;
    if (current) this.draft = { ...current };
    this.hasUnsaved = false;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  getColorValue(field: keyof ThemeConfig): string {
    return (this.draft as any)[field] ?? '#000000';
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}

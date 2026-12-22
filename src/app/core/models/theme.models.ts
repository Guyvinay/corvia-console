// ─── Theme Models ────────────────────────────────────────────────────────────

export interface ThemeConfig {
  tenantId: string;
  primaryColor: string;       // e.g. "#4338ca"
  backgroundColor: string;   // e.g. "#fafaf9"
  surfaceColor: string;      // e.g. "#ffffff"
  textPrimaryColor: string;  // e.g. "#111110"
  textSecondaryColor: string;// e.g. "#6b6a66"
  accentColor: string;       // e.g. "#4338ca"
  borderColor: string;       // e.g. "#e5e4e0"
  preset?: string;
  themeName?: string;
  updatedAt?: string;
}

export type ThemePreset = 'light' | 'dark' | 'indigo' | 'emerald' | 'purple' | 'sunset' | 'ocean' | 'monochrome' | 'custom' | string;

export interface ThemePresetOption {
  key: string;
  label: string;
  icon: string;
  config: Partial<ThemeConfig>;
  isCustom?: boolean;
}

export interface CustomSavedTheme {
  id: string;
  name: string;
  config: ThemeConfig;
  createdAt: number;
}

export const THEME_PRESETS: ThemePresetOption[] = [
  {
    key: 'light',
    label: 'Light Classic',
    icon: 'light_mode',
    config: {
      primaryColor: '#4338ca',
      backgroundColor: '#fafaf9',
      surfaceColor: '#ffffff',
      textPrimaryColor: '#111110',
      textSecondaryColor: '#6b6a66',
      accentColor: '#4338ca',
      borderColor: '#e5e4e0',
    },
  },
  {
    key: 'dark',
    label: 'Dark Slate',
    icon: 'dark_mode',
    config: {
      primaryColor: '#818cf8',
      backgroundColor: '#0f0f0f',
      surfaceColor: '#1a1a1a',
      textPrimaryColor: '#f5f5f4',
      textSecondaryColor: '#a8a29e',
      accentColor: '#818cf8',
      borderColor: '#2a2a2a',
    },
  },
  {
    key: 'indigo',
    label: 'Indigo Dusk',
    icon: 'nights_stay',
    config: {
      primaryColor: '#6366f1',
      backgroundColor: '#0b0f19',
      surfaceColor: '#111827',
      textPrimaryColor: '#f9fafb',
      textSecondaryColor: '#9ca3af',
      accentColor: '#6366f1',
      borderColor: '#1f2937',
    },
  },
  {
    key: 'emerald',
    label: 'Emerald Forest',
    icon: 'park',
    config: {
      primaryColor: '#10b981',
      backgroundColor: '#061712',
      surfaceColor: '#0c241c',
      textPrimaryColor: '#ecfdf5',
      textSecondaryColor: '#6ee7b7',
      accentColor: '#10b981',
      borderColor: '#134e4a',
    },
  },
  {
    key: 'purple',
    label: 'Cyber Synth',
    icon: 'auto_awesome',
    config: {
      primaryColor: '#a855f7',
      backgroundColor: '#12071f',
      surfaceColor: '#1e0c33',
      textPrimaryColor: '#faf5ff',
      textSecondaryColor: '#c084fc',
      accentColor: '#a855f7',
      borderColor: '#3b0764',
    },
  },
  {
    key: 'sunset',
    label: 'Sunset Amber',
    icon: 'wb_sunny',
    config: {
      primaryColor: '#f97316',
      backgroundColor: '#180c06',
      surfaceColor: '#27140a',
      textPrimaryColor: '#fff7ed',
      textSecondaryColor: '#fdba74',
      accentColor: '#f97316',
      borderColor: '#431407',
    },
  },
  {
    key: 'ocean',
    label: 'Ocean Breeze',
    icon: 'water_drop',
    config: {
      primaryColor: '#0284c7',
      backgroundColor: '#f0f9ff',
      surfaceColor: '#ffffff',
      textPrimaryColor: '#0c4a6e',
      textSecondaryColor: '#0369a1',
      accentColor: '#0284c7',
      borderColor: '#bae6fd',
    },
  },
  {
    key: 'monochrome',
    label: 'Monochrome',
    icon: 'contrast',
    config: {
      primaryColor: '#e2e8f0',
      backgroundColor: '#000000',
      surfaceColor: '#121212',
      textPrimaryColor: '#ffffff',
      textSecondaryColor: '#94a3b8',
      accentColor: '#ffffff',
      borderColor: '#262626',
    },
  },
];

export const DEFAULT_THEME: Omit<ThemeConfig, 'tenantId'> = {
  primaryColor: '#4338ca',
  backgroundColor: '#fafaf9',
  surfaceColor: '#ffffff',
  textPrimaryColor: '#111110',
  textSecondaryColor: '#6b6a66',
  accentColor: '#4338ca',
  borderColor: '#e5e4e0',
  preset: 'light',
};

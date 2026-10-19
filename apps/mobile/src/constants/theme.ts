/**
 * Mobile app palette — brand gold theme (docs/UI-BRAND-DESIGN.md §2/§4).
 *
 * Values mirror the shared `@nexus/shared` design tokens. New components can
 * read `NexusThemes` (re-exported below) directly; `Colors` stays the legacy
 * shape consumed by `useTheme()`/`ThemedText`/`ThemedView` and keeps
 * `ThemeColor` parsing unchanged.
 *
 * Rules:
 * - Gold `#F59E0B` (`accentSolid`) is a *fill* on light backgrounds; use
 *   `accentSolidText` (navy) for the label on top of it.
 * - `accent` is the text-safe variant: `#B45309` on cream, gold on navy.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#1C1917',
    background: '#FAF6EC',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#F3EEDF',
    textSecondary: '#6B6259',
    border: '#E7E0CE',
    accent: '#B45309',
    textInverse: '#FFFFFF',
    accentSolid: '#F59E0B',
    accentSolidText: '#0A0E17',
  },
  dark: {
    text: '#F5F3EE',
    background: '#0A0E17',
    backgroundElement: '#141B28',
    backgroundSelected: '#1F2A3D',
    textSecondary: '#A8B3C4',
    border: '#232F42',
    accent: '#F59E0B',
    textInverse: '#0A0E17',
    accentSolid: '#F59E0B',
    accentSolidText: '#0A0E17',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Shared design tokens (PHASE 2) — source of truth for new components. */
export { palettes as NexusThemes, spacing as NexusSpacing, radii as NexusRadii } from '@nexus/shared';

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

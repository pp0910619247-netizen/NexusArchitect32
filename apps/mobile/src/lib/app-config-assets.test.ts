import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Guards the Expo surface against drifting back to template art or duplicated
 * assets: every asset path in app.json must resolve to a real PNG, all of them
 * must be pairwise distinct, the icon roles must keep their full 1024px
 * resolution, and the retired Expo-template files must stay gone.
 */
const APP_ROOT = new URL('../../', import.meta.url);
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

type ExpoConfig = {
  icon?: string;
  ios?: { icon?: string };
  android?: {
    adaptiveIcon?: {
      backgroundColor?: string;
      foregroundImage?: string;
      backgroundImage?: string;
      monochromeImage?: string;
    };
  };
  web?: { favicon?: string };
  plugins?: Array<string | [string, Record<string, string | number>]>;
};

const parsed = JSON.parse(readFileSync(new URL('app.json', APP_ROOT), 'utf8')) as {
  expo: ExpoConfig;
};
const config = parsed.expo;
const ADAPTIVE = config.android?.adaptiveIcon ?? {};

function pngSize(buffer: Buffer): { width: number; height: number } {
  expect([...buffer.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
  expect(buffer.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function fileBuffer(relative: string): Buffer {
  return readFileSync(new URL(relative, APP_ROOT));
}

function splashConfig(): Record<string, string | number> {
  for (const plugin of config.plugins ?? []) {
    if (Array.isArray(plugin) && plugin[0] === 'expo-splash-screen') return plugin[1];
  }
  throw new Error('expo-splash-screen plugin config is missing from app.json');
}

function referencedAssets(): string[] {
  const refs: Array<string | undefined> = [
    config.icon,
    config.ios?.icon,
    config.web?.favicon,
    ADAPTIVE.foregroundImage,
    ADAPTIVE.backgroundImage,
    ADAPTIVE.monochromeImage,
    splashConfig().image as string | undefined,
  ];
  return refs.filter((ref): ref is string => typeof ref === 'string' && ref.endsWith('.png'));
}

describe('app.json assets', () => {
  it('every referenced PNG exists and is pairwise distinct', () => {
    const refs = referencedAssets();
    expect(refs.length).toBeGreaterThanOrEqual(5);
    const seen = new Set<string>();
    for (const ref of refs) {
      const buffer = fileBuffer(ref.replace(/^\.\//, ''));
      const digest = buffer.toString('base64');
      expect(seen.has(digest), ref + ' duplicates another asset').toBe(false);
      seen.add(digest);
    }
  });

  it('keeps icon roles at full resolution', () => {
    expect(pngSize(fileBuffer('assets/images/icon.png'))).toEqual({ width: 1024, height: 1024 });
    expect(ADAPTIVE.foregroundImage).toBe('./assets/images/android-icon-foreground.png');
    expect(pngSize(fileBuffer('assets/images/android-icon-foreground.png'))).toEqual({
      width: 1024,
      height: 1024,
    });
    expect(pngSize(fileBuffer('assets/images/android-icon-monochrome.png'))).toEqual({
      width: 1024,
      height: 1024,
    });
    expect(pngSize(fileBuffer('assets/images/splash-icon.png'))).toEqual({
      width: 1024,
      height: 1024,
    });
    const favicon = pngSize(fileBuffer('assets/images/favicon.png'));
    expect(favicon.width).toBeGreaterThanOrEqual(48);
    expect(favicon.height).toBe(favicon.width);
  });

  it('uses the navy brand background on native surfaces', () => {
    expect(ADAPTIVE.backgroundColor).toBe('#0A0E17');
    expect(splashConfig().backgroundColor).toBe('#0A0E17');
    expect(ADAPTIVE.backgroundImage).toBeUndefined();
  });

  it('keeps the retired Expo template assets deleted', () => {
    const retired = [
      'assets/adaptive-icon.png',
      'assets/favicon.png',
      'assets/splash.png',
      'assets/expo.icon',
      'assets/images/android-icon-background.png',
      'assets/images/expo-logo.png',
      'assets/images/logo-glow.png',
      'assets/images/logo.png',
      'assets/images/react-logo.png',
      'assets/images/tabIcons',
    ];
    for (const path of retired) {
      expect(existsSync(new URL(path, APP_ROOT)), path + ' should stay deleted').toBe(false);
    }
  });
});

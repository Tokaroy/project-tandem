import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { APP_VERSION } from './version.js';

describe('PWA Service Worker Build Stamping (vite.config.js + public/sw.js)', () => {
  it('public/sw.js declares __BUILD_HASH__ placeholder and stamps dist sw.js cleanly on build', async () => {
    const sourceSw = fs.readFileSync(path.resolve(process.cwd(), 'public', 'sw.js'), 'utf8');
    expect(sourceSw).toContain("const CACHE_NAME = 'tandem-cache-__BUILD_HASH__';");

    const tempOutDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tandem-sw-build-'));
    try {
      await build({
        configFile: path.resolve(process.cwd(), 'vite.config.js'),
        build: {
          outDir: tempOutDir,
          emptyOutDir: true
        },
        logLevel: 'silent'
      });

      const builtSwPath = path.join(tempOutDir, 'sw.js');
      expect(fs.existsSync(builtSwPath)).toBe(true);

      const builtSw = fs.readFileSync(builtSwPath, 'utf8');
      expect(builtSw).toMatch(new RegExp(`const CACHE_NAME = 'tandem-cache-${APP_VERSION.replace(/\./g, '\\.')}-[a-z0-9]+';`));
      expect(builtSw).not.toContain('__BUILD_HASH__');
    } finally {
      fs.rmSync(tempOutDir, { recursive: true, force: true });
    }
  });
});

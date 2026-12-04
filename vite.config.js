import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function readPackageVersion() {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return pkg.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

function stampServiceWorkerPlugin() {
  let outDir = 'dist';

  return {
    name: 'stamp-service-worker',
    configResolved(config) {
      outDir = config.build?.outDir || 'dist';
    },
    closeBundle() {
      const swPath = path.resolve(process.cwd(), outDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;
      const appVersion = readPackageVersion();
      const buildHash = `${appVersion}-${Date.now().toString(36)}`;
      const content = fs.readFileSync(swPath, 'utf8');
      fs.writeFileSync(swPath, content.replace(/__BUILD_HASH__/g, buildHash), 'utf8');
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), stampServiceWorkerPlugin()]
});

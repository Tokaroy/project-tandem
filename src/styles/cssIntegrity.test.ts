import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const SRC_DIR = path.join(ROOT_DIR, 'src');
const STYLES_DIR = path.join(SRC_DIR, 'styles');

const EXPECTED_STYLESHEETS = [
  'tokens.css',
  'layout.css',
  'primitives.css',
  'overview.css',
  'income.css',
  'expenses.css',
  'scenarios.css'
] as const;

const LEGACY_DIRECTORIES = ['components', 'logic', 'storage'] as const;

function collectTsxFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Extracts CSS rule selector headers from raw stylesheet content while
 * stripping comments, string literals, and declaration block bodies.
 */
function extractDefinedCssClasses(cssContent: string): Set<string> {
  const withoutComments = cssContent.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors: string[] = [];
  const blockStack: Array<'at-container' | 'rule' | 'ignored'> = [];
  let buffer = '';
  let activeQuote: '"' | "'" | null = null;

  for (let i = 0; i < withoutComments.length; i += 1) {
    const ch = withoutComments[i];

    if (activeQuote) {
      if (ch === '\\' && i + 1 < withoutComments.length) {
        i += 1;
        continue;
      }
      if (ch === activeQuote) {
        activeQuote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      activeQuote = ch;
      continue;
    }

    const topBlock = blockStack[blockStack.length - 1];

    if (ch === '{') {
      const header = buffer.trim();
      buffer = '';
      if (header.startsWith('@')) {
        const isContainerAtRule = /^@(media|supports|layer|container)\b/i.test(header);
        blockStack.push(isContainerAtRule ? 'at-container' : 'ignored');
      } else if (!topBlock || topBlock === 'at-container') {
        if (header) {
          selectors.push(header);
        }
        blockStack.push('rule');
      } else {
        blockStack.push('ignored');
      }
    } else if (ch === '}') {
      buffer = '';
      blockStack.pop();
    } else if (ch === ';') {
      buffer = '';
    } else if (!topBlock || topBlock === 'at-container') {
      buffer += ch;
    }
  }

  const definedClasses = new Set<string>();
  for (const selector of selectors) {
    for (const match of selector.matchAll(/\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g)) {
      definedClasses.add(match[1]);
    }
  }
  return definedClasses;
}

describe('Modular CSS & Architecture Integrity', () => {
  it('imports all 7 modular CSS stylesheets in exact order in src/index.css', () => {
    const indexCssPath = path.join(SRC_DIR, 'index.css');
    expect(fs.existsSync(indexCssPath)).toBe(true);

    const indexCss = fs.readFileSync(indexCssPath, 'utf8');
    const importedSheets = Array.from(
      indexCss.matchAll(/@import\s+['"]\.\/styles\/([^'"]+)['"]\s*;/g),
      (match) => match[1]
    );

    expect(importedSheets).toEqual([...EXPECTED_STYLESHEETS]);

    for (const sheet of EXPECTED_STYLESHEETS) {
      const sheetPath = path.join(STYLES_DIR, sheet);
      expect(fs.existsSync(sheetPath), `Expected stylesheet ${sheet} to exist`).toBe(true);
    }
  });

  it('confirms legacy src/components, src/logic, and src/storage directories have been removed', () => {
    for (const legacyDir of LEGACY_DIRECTORIES) {
      const fullPath = path.join(SRC_DIR, legacyDir);
      expect(fs.existsSync(fullPath), `Legacy folder src/${legacyDir} must not exist`).toBe(false);
    }
  });

  it('verifies every static className="..." across src/features, src/ui, and src/App.tsx exists in src/styles/*.css', () => {
    const tsxFiles = [
      path.join(SRC_DIR, 'App.tsx'),
      ...collectTsxFiles(path.join(SRC_DIR, 'features')),
      ...collectTsxFiles(path.join(SRC_DIR, 'ui'))
    ].filter((filePath) => fs.existsSync(filePath));

    expect(tsxFiles.length).toBeGreaterThan(0);

    const cssFiles = fs
      .readdirSync(STYLES_DIR)
      .filter((fileName) => fileName.endsWith('.css'))
      .map((fileName) => path.join(STYLES_DIR, fileName));

    expect(cssFiles.length).toBe(EXPECTED_STYLESHEETS.length);

    const combinedCss = cssFiles.map((filePath) => fs.readFileSync(filePath, 'utf8')).join('\n');
    const definedClasses = extractDefinedCssClasses(combinedCss);
    expect(definedClasses.size).toBeGreaterThan(0);

    const referencedStaticClasses = new Map<string, string[]>();

    for (const tsxPath of tsxFiles) {
      const source = fs.readFileSync(tsxPath, 'utf8');
      const relPath = path.relative(ROOT_DIR, tsxPath).replace(/\\/g, '/');

      for (const match of source.matchAll(/className="([^"]+)"/g)) {
        const classTokens = match[1].trim().split(/\s+/).filter(Boolean);
        for (const token of classTokens) {
          const files = referencedStaticClasses.get(token) ?? [];
          if (!files.includes(relPath)) {
            files.push(relPath);
          }
          referencedStaticClasses.set(token, files);
        }
      }
    }

    expect(referencedStaticClasses.size).toBeGreaterThan(0);

    const orphanedClasses: Array<{ className: string; files: string[] }> = [];
    for (const [className, files] of referencedStaticClasses.entries()) {
      if (!definedClasses.has(className)) {
        orphanedClasses.push({ className, files });
      }
    }

    expect(
      orphanedClasses,
      `Orphaned static CSS classes with no rule selector in src/styles/*.css: ${JSON.stringify(orphanedClasses)}`
    ).toEqual([]);
  });
});

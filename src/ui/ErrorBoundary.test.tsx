import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { STORAGE_KEY, LEGACY_STORAGE_KEY } from '../state/schema.ts';

describe('components/ErrorBoundary â€” App & Widget Recovery Unit Tests', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('derives error state via getDerivedStateFromError', () => {
    const err = new Error('Chart failure');
    expect(ErrorBoundary.getDerivedStateFromError(err)).toEqual({
      hasError: true,
      error: err
    });
  });

  it('renders children when hasError is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ErrorBoundary,
        { variant: 'widget' },
        React.createElement('div', null, 'Healthy Child')
      )
    );
    expect(html).toContain('Healthy Child');
    expect(html).not.toContain('role="alert"');
  });

  it('renders widget fallback UI with custom title and Retry button when crashed', () => {
    const instance = new ErrorBoundary({
      variant: 'widget',
      title: 'Chart unavailable',
      children: React.createElement('div', null, 'Hidden')
    });
    instance.state = { hasError: true, error: new Error('Boom') };

    const html = renderToStaticMarkup(instance.render());
    expect(html).toContain('role="alert"');
    expect(html).toContain('Chart unavailable');
    expect(html).toContain('Retry');
    expect(html).not.toContain('Reset Local Data');
  });

  it('renders full app fallback UI with safety backup, reload, and reset buttons', () => {
    const instance = new ErrorBoundary({
      variant: 'app',
      children: React.createElement('div', null, 'Hidden')
    });
    instance.state = { hasError: true, error: new Error('Crash') };

    const html = renderToStaticMarkup(instance.render());
    expect(html).toContain('Something went wrong rendering Project Tandem');
    expect(html).toContain('Download Safety Backup (.json)');
    expect(html).toContain('Reload App');
    expect(html).toContain('Reset Local Data');
  });

  it('handleRetryWidget clears error state and handleResetLocalData removes primary storage key and reloads', () => {
    const instance = new ErrorBoundary({ variant: 'widget' });
    const setStateSpy = vi.spyOn(instance, 'setState').mockImplementation(() => {});

    instance.handleRetryWidget();
    expect(setStateSpy).toHaveBeenCalledWith({ hasError: false, error: null });

    const removeItem = vi.fn();
    const reload = vi.fn();
    vi.stubGlobal('window', {
      localStorage: { removeItem },
      location: { reload }
    });

    instance.handleResetLocalData();
    expect(removeItem).toHaveBeenCalledWith(STORAGE_KEY);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('handleDownloadSafetyBackup falls back to LEGACY_STORAGE_KEY when primary key is absent', async () => {
    let capturedBlob: Blob | null = null;
    const click = vi.fn();
    const anchor = { href: '', download: '', click };
    const getItem = vi.fn((key) => (key === LEGACY_STORAGE_KEY ? '{"partners":[]}' : null));

    vi.stubGlobal('window', {
      localStorage: { getItem }
    });
    vi.stubGlobal('document', {
      createElement: vi.fn(() => anchor),
      body: { appendChild: vi.fn(), removeChild: vi.fn() }
    });
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn((blob) => {
        capturedBlob = blob;
        return 'blob:recovery';
      }),
      revokeObjectURL: vi.fn()
    });

    const instance = new ErrorBoundary({ variant: 'app' });
    instance.handleDownloadSafetyBackup();

    expect(click).toHaveBeenCalledTimes(1);
    expect(anchor.download).toMatch(/^project-tandem-recovery-\d{4}-\d{2}-\d{2}\.json$/);
    expect(await capturedBlob!.text()).toBe('{"partners":[]}');
  });
});

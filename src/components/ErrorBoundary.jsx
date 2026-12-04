import React from 'react';
import { STORAGE_KEY, LEGACY_STORAGE_KEY } from '../state/schema.js';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Project Tandem UI ErrorBoundary caught error:', error, errorInfo);
  }

  handleDownloadSafetyBackup = () => {
    try {
      const raw =
        window.localStorage.getItem(STORAGE_KEY) ||
        window.localStorage.getItem(LEGACY_STORAGE_KEY) ||
        '{}';
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().split('T')[0];
      a.href = url;
      a.download = `project-tandem-recovery-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Ignore fallback download errors
    }
  };

  handleReload = () => {
    window.location.reload();
  };

  handleResetLocalData = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    window.location.reload();
  };

  handleRetryWidget = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const variant = this.props.variant || 'app';
    if (variant === 'widget') {
      return (
        <div className="error-boundary-widget" role="alert">
          <div className="error-boundary-widget-title">
            {this.props.title || 'Widget unavailable'}
          </div>
          <p className="error-boundary-widget-desc">
            Unable to render this visualization right now. Your household data is safe.
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={this.handleRetryWidget}
          >
            Retry
          </button>
        </div>
      );
    }

    return (
      <div className="error-boundary-screen" role="alert">
        <div className="error-boundary-card">
          <h1 className="error-boundary-title">Something went wrong rendering Project Tandem</h1>
          <p className="error-boundary-desc">
            An unexpected display error occurred. Your local household data has not been uploaded or deleted.
          </p>
          <div className="error-boundary-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={this.handleDownloadSafetyBackup}
            >
              Download Safety Backup (.json)
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={this.handleReload}
            >
              Reload App
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={this.handleResetLocalData}
            >
              Reset Local Data
            </button>
          </div>
        </div>
      </div>
    );
  }
}

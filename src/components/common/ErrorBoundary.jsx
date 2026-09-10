import { Component } from 'react';
import { Button } from './Button';

/**
 * ErrorBoundary — catches unhandled render errors and shows a recoverable
 * fallback instead of a black screen. Use sparingly: only at page-level
 * boundaries (e.g. wrapping the requester dashboard) so a single bad row
 * can't take the whole app down.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, errorInfo) {
    // eslint-disable-next-line no-console
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4 sm:p-6">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 sm:p-8 max-w-md w-full shadow-[var(--modal-shadow)] text-center">
            <div className="text-4xl mb-3">⚠️</div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] mb-2">
              Something went wrong
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mb-4 leading-relaxed">
              The page hit an unexpected error and was paused to keep the rest
              of the app working. You can retry, or head back to the homepage.
            </p>
            {this.state.error?.message && (
              <p className="text-[11px] font-mono text-[var(--color-danger)] bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md p-2.5 mb-4 break-words text-left">
                {this.state.error.message}
              </p>
            )}
            <div className="flex gap-2 justify-center">
              <Button variant="secondary" size="sm" onClick={this.handleReset}>
                Try Again
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  window.location.href = '/';
                }}
              >
                Go Home
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

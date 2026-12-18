import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Optional retry hook (tests). Defaults to reloading the page. */
  onRetry?: () => void;
  /** Optional error reporter. */
  onError?: (error: Error, info: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Last-resort crash screen. Keeps the app honest: a friendly message in Roman
 * Urdu + English and a single "Dobara koshish karein" button.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
    if (this.props.onRetry) {
      this.props.onRetry();
      return;
    }
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-svh items-center justify-center px-4 py-10">
        <div
          role="alert"
          className="card w-full max-w-[560px] p-5 text-center sm:p-7"
          style={{ borderColor: 'rgba(239,68,68,0.35)' }}
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-dangerous/40 bg-dangerous/10 text-dangerous">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3.5 22 21H2L12 3.5Z" />
              <path d="M12 9v5" />
              <circle cx="12" cy="17.5" r=".7" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-white">Kuch ghalat ho gaya</h1>
          <p className="mt-2 text-sm leading-relaxed text-mist">
            MHZALY ko ek ghair mutawaqqa error aayi. Aap ka text kisi server par nahi bheja gaya.
          </p>
          <p className="mt-1 font-mono text-[11px] leading-relaxed text-muted">
            Something went wrong. Your text was not uploaded.
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="focus-ring mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-accent px-4 py-3 text-sm font-bold text-ink transition-colors hover:bg-[#65f6ff]"
          >
            Dobara koshish karein
          </button>
        </div>
      </div>
    );
  }
}

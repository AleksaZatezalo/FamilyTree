import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { buttonClass } from './ui/Button';

interface State {
  failed: boolean;
}

/** Last line of defence: a rendering bug shows this instead of a blank page. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unexpected error in the interface', error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-4">
        <div
          role="alert"
          className="max-w-md rounded-xl border border-red-200 bg-red-50 p-6 text-center"
        >
          <h1 className="text-lg font-semibold text-red-800">Something went wrong</h1>
          <p className="mt-1 text-sm text-red-700">
            The page ran into an unexpected problem. Your data is safe. Reloading usually fixes it.
          </p>
          <button
            type="button"
            className={`${buttonClass('primary')} mt-4`}
            onClick={() => window.location.reload()}
          >
            Reload the page
          </button>
        </div>
      </main>
    );
  }
}

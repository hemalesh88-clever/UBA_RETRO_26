import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-cream flex items-center justify-center p-4">
          <div className="card max-w-md w-full text-center border-terracotta/40">
            <div className="w-14 h-14 rounded-2xl bg-terracotta/12 border border-terracotta/30 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-7 h-7 text-terracotta" />
            </div>
            <h1 className="font-display text-2xl font-bold text-forest uppercase mb-2">
              Connection Interrupted
            </h1>
            <p className="text-charcoal-muted text-sm mb-6">
              A temporary network hiccup occurred while loading the portal. Reload cleanly to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary w-full justify-center"
            >
              <RefreshCw className="w-4 h-4" /> Reload Portal
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

import React from 'react';
import { Warning, ArrowsClockwise, ArrowCounterClockwise } from '@phosphor-icons/react';
import { reportClientError } from '../../lib/telemetry';
import { RETRO_LOGO_PATH, RETRO_WORDMARK_PATH } from './RetroLogo';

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

  componentDidCatch(error: Error): void {
    reportClientError('React.ErrorBoundary', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="viewport-stable bg-cream flex items-center justify-center p-4 safe-area-top safe-area-bottom">
          <div className="card max-w-md w-full text-center border-[#EF4444]/40 shadow-theme-lg">
            <div className="inline-flex items-center justify-center gap-2.5 mb-4">
              <img
                src={RETRO_LOGO_PATH}
                alt="RETRO"
                width={32}
                height={32}
                className="w-8 h-8 rounded-full ring-1 ring-[#FF6A00]/30 object-contain"
              />
              <img
                src={RETRO_WORDMARK_PATH}
                alt="RETRO"
                className="h-7 w-auto object-contain"
              />
            </div>
            <div className="w-14 h-14 rounded-2xl bg-[#EF4444]/12 border border-[#EF4444]/30 flex items-center justify-center mx-auto mb-4">
              <Warning weight="duotone" className="w-7 h-7 text-[#EF4444]" />
            </div>
            <h1 className="font-display text-2xl font-bold text-charcoal uppercase mb-2">
              Connection Interrupted
            </h1>
            <p className="text-charcoal-muted text-sm mb-6">
              A temporary network or rendering hiccup occurred while loading the portal. Retry or reload cleanly to continue.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="btn-secondary flex-1 justify-center"
              >
                <ArrowCounterClockwise className="w-4 h-4" /> Try Again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn-primary flex-1 justify-center"
              >
                <ArrowsClockwise className="w-4 h-4" /> Reload Portal
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

import React, { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFFDF7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#242424]/10 rounded-xl p-8 text-center">
            <h2 className="font-serif text-2xl text-[#722F37] mb-3">Unable to load view</h2>
            <p className="text-sm text-[#242424]/70 mb-6 leading-relaxed">
              We encountered an unexpected error while loading the boutique. Please refresh to continue.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 rounded-lg bg-[#722F37] text-[#FFFDF7] text-sm font-medium hover:bg-[#562127] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

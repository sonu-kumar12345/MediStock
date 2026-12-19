import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="liquid-canvas" aria-hidden="true">
          <div className="liquid-orb liquid-orb-1" />
          <div className="liquid-orb liquid-orb-2" />
        </div>
        <div className="liquid-glass-strong rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <div
            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
            style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight">Something went wrong</h1>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="liquid-btn-primary px-5 py-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            Reload MediStock
          </button>
        </div>
      </div>
    );
  }
}

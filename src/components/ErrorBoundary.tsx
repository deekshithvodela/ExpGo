import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="plasma-workspace" style={{ paddingTop: '3rem' }}>
          <div className="card-elevated" style={{ maxWidth: 540, margin: '0 auto' }}>
            <h2 style={{ marginTop: 0, color: 'var(--accent-crimson)' }}>Something went wrong</h2>
            <p style={{ color: 'var(--text-secondary)' }}>{this.state.message}</p>
            <button
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}


import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './primitives';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected interface error' };
  }

  componentDidCatch(error: Error) {
    console.error('[ErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="font-heading text-xl font-bold text-text-primary">Something went wrong</h2>
          <p className="mt-1.5 max-w-md text-[13.5px] text-text-secondary">{this.state.message}</p>
          <Button
            className="mt-5"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              window.location.reload();
            }}
          >
            Reload Application
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

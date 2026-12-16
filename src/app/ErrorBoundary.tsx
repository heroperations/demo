import { Component, type ReactNode } from 'react';

import { STORAGE_KEY } from '../stores/persistence';

/** A screen that cannot draw offers a way back instead of going blank in front of an audience. */
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  reset = (): void => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage is unavailable, so a reload already starts clean.
    }
    window.location.assign(import.meta.env.BASE_URL);
  };

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash" role="alert">
        <h1>This screen could not be shown</h1>
        <p>Resetting restores the demonstration data.</p>
        <button type="button" onClick={this.reset}>
          Reset demonstration
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;

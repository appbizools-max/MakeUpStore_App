import React from 'react';
import { AlertCircle, RefreshCw, Home } from 'lucide-react';
import { captureAdminError } from '../../utils/errorReporter';

export class AdminErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, componentStack: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    if (errorInfo?.componentStack) {
      this.setState({ componentStack: errorInfo.componentStack });
      console.error('[AdminErrorBoundary] Component stack:', errorInfo.componentStack);
    }
    captureAdminError({
      module: this.props.moduleName || 'AdminErrorBoundary',
      screen: this.props.screenName || (typeof window !== 'undefined' ? window.location.hash || '/' : 'unknown'),
      functionality: 'react_render',
      severity: 'error',
      message: error?.message || 'Component render failure',
      error
    });
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null });
    try {
      sessionStorage.removeItem('salbeau_vite_chunk_reload');
    } catch (e) {}
    window.location.reload();
  };

  handleResetState = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      const errorMsg = this.state.error?.message || String(this.state.error || '');
      const isDynamicImportError =
        errorMsg.includes('dynamically imported module') ||
        errorMsg.includes('Failed to fetch') ||
        errorMsg.includes('Importing a module script failed');

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="bg-white max-w-lg w-full p-8 rounded-2xl shadow-xl border border-rose-100 text-center animate-fade-in">
            <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-rose-200">
              <AlertCircle size={32} />
            </div>

            <h2 className="text-xl font-bold text-slate-800 mb-2">
              {isDynamicImportError ? 'Module Connection Interrupted' : 'Panel Component Interrupted'}
            </h2>

            <p className="text-sm text-slate-500 leading-relaxed mb-6">
              {isDynamicImportError
                ? 'A recent cache wipe, background reload, or module update occurred. Click "Reload Panel" below to load the latest build.'
                : 'An unexpected client error occurred while rendering this view. Your database connections and administrative privileges are protected.'}
            </p>

            {this.state.error && (
              <div className="text-left bg-slate-900 text-rose-300 p-3 rounded-lg text-xs font-mono mb-6 overflow-x-auto max-h-40 space-y-2">
                <div>{errorMsg}</div>
                {this.state.componentStack && (
                  <div className="text-[10px] text-slate-400 whitespace-pre-wrap">
                    {this.state.componentStack.split('\n').slice(0, 6).join('\n')}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-3">
              <button
                onClick={this.handleResetState}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-all flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw size={16} /> Reset View
              </button>

              <button
                onClick={this.handleReload}
                className="px-5 py-2.5 bg-[#D81B60] hover:bg-[#a63965] text-white font-semibold rounded-xl text-sm transition-all shadow-sm flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw size={16} /> Reload Panel
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}


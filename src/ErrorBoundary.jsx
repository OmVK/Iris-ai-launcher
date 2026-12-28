import React from "react";
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, retryCount: 0 };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error(`ErrorBoundary(${this.props.scope || 'root'}) caught an error`, error, errorInfo);
    try {
      const raw = localStorage.getItem('iris_crash_logs_v1');
      const logs = raw ? JSON.parse(raw) : [];
      logs.push({
        ts: new Date().toISOString(),
        scope: this.props.scope || 'root',
        message: error ? String(error) : 'Unknown error',
        stack: (errorInfo?.componentStack || error?.stack || '').slice(0, 600),
      });
      if (logs.length > 20) logs.splice(0, logs.length - 20);
      localStorage.setItem('iris_crash_logs_v1', JSON.stringify(logs));
    } catch {
      // ignore storage errors
    }
  }
  handleRetry = () => {
    if (this.state.retryCount >= 5) {
      if (this.props.compact && typeof this.props.onReset === 'function') {
        this.setState({ hasError: false, error: null, errorInfo: null, retryCount: 0 });
        this.props.onReset();
        return;
      }
      window.location.reload()
      return
    }
    this.setState({ hasError: false, error: null, errorInfo: null, retryCount: this.state.retryCount + 1 });
  }
  render() {
    if (this.state.hasError) {
      const maxRetriesReached = this.state.retryCount >= 5
      if (this.props.compact) {
        const label = this.props.scope ? `${this.props.scope} module` : 'This module'
        return (
          <div style={{ padding: 16, margin: 12, color: "#dfe2ef", backgroundColor: "rgba(2, 6, 23, 0.92)", border: "1px solid rgba(255, 23, 68, 0.35)", borderRadius: 12, fontFamily: "monospace", display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start", justifyContent: "center" }}>
            <div style={{ color: "#ff1744", fontSize: 12, fontWeight: "bold" }}>{label.toUpperCase()} ERROR</div>
            <div style={{ color: "#94a3b8", fontSize: 11 }}>{this.state.error ? String(this.state.error) : "Unexpected render error."}</div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={this.handleRetry}
                style={{ padding: "6px 12px", backgroundColor: "rgba(0,242,255,0.12)", border: "1px solid rgba(0,242,255,0.4)", color: "#00f2ff", cursor: "pointer", fontSize: 11, fontWeight: "bold", borderRadius: 6 }}
              >
                {maxRetriesReached ? "RESET" : `RETRY (${this.state.retryCount + 1}/5)`}
              </button>
              {typeof this.props.onReset === 'function' && (
                <button
                  onClick={this.props.onReset}
                  style={{ padding: "6px 12px", backgroundColor: "rgba(148,163,184,0.12)", border: "1px solid rgba(148,163,184,0.35)", color: "#cbd5e1", cursor: "pointer", fontSize: 11, fontWeight: "bold", borderRadius: 6 }}
                >
                  DISMISS
                </button>
              )}
            </div>
          </div>
        );
      }
      return (
        <div style={{ padding: 20, color: "#dfe2ef", backgroundColor: "#020617", zIndex: 9999, position: "fixed", inset: 0, overflow: "auto", fontFamily: "monospace" }}>
          <h1 style={{ color: "#ff1744", fontSize: 16, marginBottom: 8 }}>SYSTEM ERROR // COGNITIVE CORE EXCEPTION</h1>
          <p style={{ color: "#8892a4", fontSize: 11, marginBottom: 12 }}>IRIS encountered an unexpected error and needs to recover.</p>
          <details style={{ whiteSpace: "pre-wrap", fontSize: 10, color: "#8892a4", marginBottom: 16 }}>
            <summary style={{ color: "#00f2ff", cursor: "pointer", marginBottom: 8 }}>Click for error details</summary>
            {this.state.error && this.state.error.toString()}
            <br />
            {this.state.errorInfo && this.state.errorInfo.componentStack}
          </details>
          {!maxRetriesReached ? (
            <button
              onClick={this.handleRetry}
              style={{ padding: "8px 16px", backgroundColor: "rgba(0,242,255,0.1)", border: "1px solid rgba(0,242,255,0.4)", color: "#00f2ff", cursor: "pointer", fontSize: 11, fontWeight: "bold", borderRadius: 4 }}
            >
              RESTART SYSTEM ({this.state.retryCount + 1}/5)
            </button>
          ) : (
            <p style={{ color: "#ff1744", fontSize: 11, marginBottom: 8 }}>Max retries reached. Reloading...</p>
          )}
          <button
            onClick={() => window.location.reload()}
            style={{ marginLeft: 8, padding: "8px 16px", backgroundColor: "rgba(255,23,68,0.1)", border: "1px solid rgba(255,23,68,0.4)", color: "#ff1744", cursor: "pointer", fontSize: 11, fontWeight: "bold", borderRadius: 4 }}
          >
            FORCE RELOAD
          </button>
          <button
            onClick={() => {
              const txt = `${this.state.error || ''}\n${this.state.errorInfo?.componentStack || ''}`
              navigator.clipboard?.writeText(txt).catch(() => {})
            }}
            style={{ marginLeft: 8, padding: "8px 16px", backgroundColor: "rgba(148,163,184,0.12)", border: "1px solid rgba(148,163,184,0.35)", color: "#cbd5e1", cursor: "pointer", fontSize: 11, fontWeight: "bold", borderRadius: 4 }}
          >
            COPY LOG
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

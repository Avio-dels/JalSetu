import { Component } from "react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("JalSetu Error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
          background: "#F0F5FA", fontFamily: "'IBM Plex Mono', monospace", padding: "2rem",
        }}>
          <div style={{
            background: "#fff", border: "1px solid #E2E8F0", borderRadius: "16px",
            padding: "2.5rem", maxWidth: "480px", textAlign: "center",
            boxShadow: "0 8px 32px rgba(15,76,129,0.12)",
          }}>
            <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>⚠️</div>
            <h2 style={{
              fontFamily: "'Barlow Condensed', sans-serif", fontSize: "1.5rem",
              fontWeight: 700, color: "#1E293B", marginBottom: "0.5rem",
            }}>
              Something went wrong
            </h2>
            <p style={{ fontSize: "0.82rem", color: "#64748B", lineHeight: 1.6, marginBottom: "1.5rem" }}>
              JalSetu encountered an unexpected error. Your assessment data is safe in the browser.
            </p>
            <div style={{
              background: "#F4F7FB", border: "1px solid #E2E8F0", borderRadius: "8px",
              padding: "0.75rem", marginBottom: "1.5rem", textAlign: "left",
              fontSize: "0.7rem", color: "#C62828", fontFamily: "'IBM Plex Mono', monospace",
              wordBreak: "break-word", maxHeight: "120px", overflow: "auto",
            }}>
              {this.state.error?.message || "Unknown error"}
            </div>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
              style={{
                padding: "0.7rem 2rem", background: "#0F4C81", border: "none",
                borderRadius: "10px", color: "#fff", fontFamily: "'IBM Plex Mono', monospace",
                fontSize: "0.85rem", fontWeight: 700, cursor: "pointer",
              }}
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

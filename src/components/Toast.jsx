import { useState, useCallback, createContext, useContext } from "react";

const ToastContext = createContext(null);

let toastId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = "info", duration = 3000) => {
    const id = ++toastId;
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, duration);
  }, []);

  const toast = useCallback((msg) => addToast(msg, "info"), [addToast]);
  toast.success = (msg) => addToast(msg, "success", 3000);
  toast.error = (msg) => addToast(msg, "error", 4000);
  toast.warning = (msg) => addToast(msg, "warning", 3500);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

const COLORS = {
  info: { bg: "#0F4C81", border: "#1565C0" },
  success: { bg: "#2E7D32", border: "#4CAF50" },
  error: { bg: "#C62828", border: "#EF5350" },
  warning: { bg: "#D97706", border: "#F59E0B" },
};

const ICONS = { info: "ℹ", success: "✓", error: "✕", warning: "⚠" };

function ToastContainer({ toasts, onRemove }) {
  if (toasts.length === 0) return null;
  return (
    <div style={{
      position: "fixed", bottom: "1.5rem", left: "50%", transform: "translateX(-50%)",
      zIndex: 9999, display: "flex", flexDirection: "column-reverse", gap: "0.5rem",
      maxWidth: "400px", width: "calc(100% - 2rem)", pointerEvents: "none",
    }}>
      {toasts.map(t => {
        const c = COLORS[t.type] || COLORS.info;
        return (
          <div key={t.id} onClick={() => onRemove(t.id)} style={{
            pointerEvents: "auto", background: c.bg, color: "#fff",
            padding: "0.7rem 1rem", borderRadius: "10px",
            boxShadow: "0 8px 32px rgba(0,0,0,0.25)",
            fontFamily: "'IBM Plex Mono', monospace", fontSize: "0.78rem",
            fontWeight: 500, cursor: "pointer", display: "flex", alignItems: "center",
            gap: "0.6rem", animation: "toastSlideIn 0.25s ease",
            borderLeft: `4px solid ${c.border}`,
          }}>
            <span style={{ fontSize: "0.9rem", flexShrink: 0 }}>{ICONS[t.type]}</span>
            <span style={{ flex: 1 }}>{t.message}</span>
          </div>
        );
      })}
      <style>{`
        @keyframes toastSlideIn {
          from { opacity: 0; transform: translateY(12px) scale(0.95); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
    </div>
  );
}

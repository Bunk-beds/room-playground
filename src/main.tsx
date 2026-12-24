import { StrictMode, Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

// ponytail: inline boundary, no separate file — promote only if more boundaries appear.
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <div style={{ display: "grid", placeItems: "center", minHeight: "100vh", gap: 12, textAlign: "center", fontFamily: "system-ui, sans-serif" }}>
          <p>Something broke while loading the room planner: {this.state.error.message}</p>
          <p>Reload the page to try again — your saved plan is kept in the browser.</p>
          <button onClick={() => window.location.reload()}>Reload</button>
        </div>
      );
    return this.props.children;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

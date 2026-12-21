import { AlertTriangle, Inbox } from "lucide-react";

export function LoadingState({ message = "Loading data…" }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

export function EmptyState({ icon = null, title = "Nothing here yet", description = "", action = null }) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon" aria-hidden="true">
        {icon || <Inbox size={24} strokeWidth={1.8} />}
      </div>
      <h3 className="empty-state__title">{title}</h3>
      {description ? <p className="empty-state__desc">{description}</p> : null}
      {action}
    </div>
  );
}

export function ErrorBanner({ message, onRetry = null }) {
  return (
    <div className="banner banner--error" role="alert">
      <AlertTriangle size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0, marginTop: "1px" }} />
      <div className="banner__content">{message}</div>
      {onRetry ? (
        <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  );
}

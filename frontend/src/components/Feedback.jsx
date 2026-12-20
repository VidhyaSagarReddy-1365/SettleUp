export function LoadingState({ message = "Loading data…" }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

export function EmptyState({ icon = "📭", title = "Nothing here yet", description = "", action = null }) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon" aria-hidden="true">
        {icon}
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
      <span aria-hidden="true">⚠️</span>
      <div className="banner__content">{message}</div>
      {onRetry ? (
        <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  );
}

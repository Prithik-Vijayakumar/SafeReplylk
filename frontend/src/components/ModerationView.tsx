import { useMemo, useState } from "react";
import type { FlagItem, FlagStatus } from "../api";
import { Icon } from "./Primitives";

type Filter = "all" | FlagStatus;

export function ModerationView({
  flags,
  loading,
  error,
  onRefresh,
  onModerate,
  moderatingId,
}: {
  flags: FlagItem[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onModerate: (id: string, status: "verified" | "dismissed") => void;
  moderatingId: string | null;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const counts = useMemo(
    () => ({
      pending: flags.filter((f) => f.status === "pending").length,
      verified: flags.filter((f) => f.status === "verified").length,
      dismissed: flags.filter((f) => f.status === "dismissed").length,
    }),
    [flags],
  );
  const visible = filter === "all" ? flags : flags.filter((f) => f.status === filter);
  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "All reports", count: flags.length },
    { id: "pending", label: "Pending", count: counts.pending },
    { id: "verified", label: "Verified", count: counts.verified },
    { id: "dismissed", label: "Dismissed", count: counts.dismissed },
  ];

  return (
    <section className="panel list-panel">
      <div className="list-header">
        <div>
          <div className="eyebrow">ADMIN WORKSPACE</div>
          <h2>Community flag queue</h2>
          <p>Review reports submitted by SafeReply users.</p>
        </div>
        <button className="outline-button" onClick={onRefresh} disabled={loading}>
          <Icon name="refresh" size={16} />
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      <div className="filter-pills moderation-filters">
        {filters.map((f) => (
          <button key={f.id} className={filter === f.id ? "active" : ""} onClick={() => setFilter(f.id)}>
            {f.label}<b>{f.count}</b>
          </button>
        ))}
      </div>
      {error && <p className="feedback error">{error}</p>}
      {loading && flags.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><Icon name="refresh" /></span>
          <b>Loading reports</b>
          <p>Fetching the current moderation queue.</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><Icon name="shield" /></span>
          <b>{flags.length ? "No reports in this view" : "Queue is clear"}</b>
          <p>{flags.length ? "Choose another status filter to see more reports." : "New community flags will appear here for review."}</p>
        </div>
      ) : (
        <div className="moderation-list">
          {visible.map((flag) => (
            <article className="moderation-card" key={flag.id}>
              <div className="moderation-card-main">
                <span className={`flag-status ${flag.status}`}><i />{flag.status}</span>
                <p>{flag.reason}</p>
                <div className="flag-submission">
                  <span>SCAN ID</span>
                  <code>{flag.scan_id ?? "Unlinked"}</code>
                </div>
              </div>
              <div className="moderation-actions">
                {flag.status === "pending" ? (
                  <>
                    <button
                      className="verify-button"
                      onClick={() => onModerate(flag.id, "verified")}
                      disabled={moderatingId === flag.id}
                    >
                      <Icon name={moderatingId === flag.id ? "refresh" : "check"} size={15} />
                      {moderatingId === flag.id ? "Updating…" : "Verify"}
                    </button>
                    <button
                      className="dismiss-button"
                      onClick={() => onModerate(flag.id, "dismissed")}
                      disabled={moderatingId === flag.id}
                    >
                      <Icon name="close" size={15} />Dismiss
                    </button>
                  </>
                ) : (
                  <span className="resolved-label">
                    <Icon name={flag.status === "verified" ? "check" : "close"} size={15} />
                    {flag.status === "verified" ? "Verified" : "Dismissed"}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
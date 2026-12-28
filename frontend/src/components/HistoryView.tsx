import { useMemo, useState } from "react";
import type { SubmissionHistoryItem, Verdict } from "../api";
import { Icon, RuleChips, StatusBadge } from "./Primitives";

type Filter = "all" | Verdict;

export function HistoryView({
  history,
  total,
  limit,
  offset,
  loading,
  deletingId,
  error,
  onRefresh,
  onDelete,
  onPageChange,
}: {
  history: SubmissionHistoryItem[];
  total: number;
  limit: number;
  offset: number;
  loading: boolean;
  deletingId: string | null;
  error: string | null;
  onRefresh: () => void;
  onDelete: (scanId: string) => void;
  onPageChange: (offset: number) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(
    () => ({
      high: history.filter((h) => h.verdict === "high_risk").length,
      suspicious: history.filter((h) => h.verdict === "suspicious").length,
    }),
    [history],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter(
      (h) =>
        (filter === "all" || h.verdict === filter) &&
        (!q || `${h.sanitized_preview} ${h.explanation} ${h.matched_rules.join(" ")}`.toLowerCase().includes(q)),
    );
  }, [history, filter, query]);

  return (
    <section className="panel list-panel">
      <div className="list-header">
        <div>
          <div className="eyebrow">YOUR ACTIVITY</div>
          <h2>Scan history</h2>
          <p>Showing {history.length ? offset + 1 : 0}–{offset + history.length} of {total} scans, visible only to you.</p>
        </div>
        <button className="outline-button" onClick={onRefresh} disabled={loading}>
          <Icon name="refresh" size={16} />
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      <div className="summary-strip">
        <div><span>Total scans</span><b>{total}</b></div>
        <div><span>High risk caught</span><b className="summary-red">{counts.high}</b></div>
        <div><span>Suspicious</span><b className="summary-amber">{counts.suspicious}</b></div>
        <div className="summary-icon"><Icon name="scan" size={19} /></div>
      </div>
      <div className="history-tools">
        <div className="search-field">
          <Icon name="search" size={17} />
          <input
            aria-label="Search scan history"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search content, explanation, or signals"
          />
        </div>
        <div className="filter-pills" aria-label="Filter by verdict">
          {(["all", "high_risk", "suspicious", "low"] as Filter[]).map((f) => (
            <button key={f} className={filter === f ? "active" : ""} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : f === "high_risk" ? "High risk" : f === "low" ? "Low risk" : "Suspicious"}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="feedback error">{error}</p>}
      {loading && history.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><Icon name="refresh" /></span>
          <b>Loading your scans</b>
          <p>Fetching your latest analysis history.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><Icon name={history.length ? "search" : "scan"} /></span>
          <b>{history.length ? "No matching scans" : "No scans yet"}</b>
          <p>{history.length ? "Try a different search or verdict filter." : "Your completed checks will appear here."}</p>
        </div>
      ) : (
        <div className="history-list">
          {filtered.map((item) => (
            <article className="history-card" key={item.scan_id}>
              <div className="history-card-head">
                <div className="history-card-tags">
                  <StatusBadge verdict={item.verdict} />
                  <span className="type-tag">
                    {item.input_type === "image" ? "Screenshot text" : item.input_type === "apk" ? "Permissions" : item.input_type === "url" ? "Link" : "Message"}
                  </span>
                </div>
                <time>{new Date(item.created_at).toLocaleString()}</time>
              </div>
              <p className="history-preview">{item.sanitized_preview || "No preview available"}</p>
              <div className="history-explanation">{item.explanation}</div>
              <RuleChips rules={item.matched_rules} />
              <div className="history-card-foot">
                <span><b>{item.risk_score}</b> / 100 risk score</span>
                <code>{item.scan_id}</code>
                <button
                  type="button"
                  className="text-button"
                  disabled={deletingId === item.scan_id}
                  onClick={() => onDelete(item.scan_id)}
                >
                  {deletingId === item.scan_id ? "Deleting…" : "Delete"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {total > limit && (
        <nav className="history-pagination" aria-label="Scan history pages">
          <button type="button" disabled={loading || offset === 0} onClick={() => onPageChange(Math.max(0, offset - limit))}>
            <Icon name="arrow" size={15} /> Previous
          </button>
          <span>Page {Math.floor(offset / limit) + 1} of {Math.ceil(total / limit)}</span>
          <button type="button" disabled={loading || offset + limit >= total} onClick={() => onPageChange(offset + limit)}>
            Next <Icon name="arrow" size={15} />
          </button>
        </nav>
      )}
    </section>
  );
}

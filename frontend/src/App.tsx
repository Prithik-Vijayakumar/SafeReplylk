import { useEffect, useState, type FormEvent } from "react";
import {
  analyzeContent,
  createFlag,
  fetchHealth,
  fetchMe,
  listFlags,
  listSubmissions,
  loginUser,
  moderateFlag,
  registerUser,
  type AnalysisResult,
  type FlagItem,
  type HealthStatus,
  type InputType,
  type SubmissionHistoryItem,
  type User,
  type Verdict,
} from "./api";

const TOKEN_STORAGE_KEY = "safereply_access_token";

const SAMPLES: { label: string; type: InputType; content: string }[] = [
  {
    label: "Bank OTP SMS",
    type: "text",
    content: "Urgent: BOC account suspended, share your OTP immediately at http://verify-boc.xyz",
  },
  {
    label: "Shortened Prize URL",
    type: "url",
    content: "http://bit.ly/claim-free-prize",
  },
  {
    label: "Risky APK Permissions",
    type: "apk",
    content: "Manifest requests READ_SMS, RECEIVE_SMS, and BIND_ACCESSIBILITY_SERVICE",
  },
];

function verdictStyles(verdict: Verdict): { badge: string; bar: string; label: string } {
  if (verdict === "high_risk") {
    return {
      badge: "bg-red-500/15 text-red-300 border-red-500/40",
      bar: "bg-red-500",
      label: "High Risk",
    };
  }
  if (verdict === "suspicious") {
    return {
      badge: "bg-amber-500/15 text-amber-300 border-amber-500/40",
      bar: "bg-amber-400",
      label: "Suspicious",
    };
  }
  return {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
    bar: "bg-emerald-500",
    label: "Low Risk",
  };
}

function flagStatusBadge(status: FlagItem["status"]): string {
  if (status === "verified") return "bg-emerald-500/15 text-emerald-300 border-emerald-500/40";
  if (status === "dismissed") return "bg-slate-600/30 text-slate-300 border-slate-500/40";
  return "bg-amber-500/15 text-amber-300 border-amber-500/40";
}

export default function App() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_STORAGE_KEY),
  );
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<"analyze" | "history" | "flags">("analyze");

  // Auth form state
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Analyzer state
  const [inputType, setInputType] = useState<InputType>("text");
  const [content, setContent] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  // Flag form state
  const [flagReason, setFlagReason] = useState("");
  const [flagging, setFlagging] = useState(false);
  const [flagError, setFlagError] = useState<string | null>(null);
  const [flagSuccess, setFlagSuccess] = useState<string | null>(null);

  // Scan history state
  const [history, setHistory] = useState<SubmissionHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Admin moderation state
  const [flags, setFlags] = useState<FlagItem[]>([]);
  const [flagsLoading, setFlagsLoading] = useState(false);
  const [flagsError, setFlagsError] = useState<string | null>(null);
  const [moderatingId, setModeratingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch(() => {
        if (active) setHealth({ status: "offline", db: "unknown" });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetchMe(token)
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken(null);
        setUser(null);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function refreshHistory(activeToken: string) {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const items = await listSubmissions(activeToken);
      setHistory(items);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Could not load scan history.");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function refreshFlags(activeToken: string) {
    setFlagsLoading(true);
    setFlagsError(null);
    try {
      const items = await listFlags(activeToken);
      setFlags(items);
    } catch (err) {
      setFlagsError(err instanceof Error ? err.message : "Could not load flags.");
    } finally {
      setFlagsLoading(false);
    }
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);

    try {
      if (authMode === "register") {
        await registerUser(email.trim(), password);
        setAuthNotice("Account created. Sign in with your new credentials.");
        setAuthMode("login");
        setPassword("");
      } else {
        const tokenResp = await loginUser(email.trim(), password);
        localStorage.setItem(TOKEN_STORAGE_KEY, tokenResp.access_token);
        setToken(tokenResp.access_token);
        const profile = await fetchMe(tokenResp.access_token);
        setUser(profile);
        setPassword("");
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setTab("analyze");
    setResult(null);
    setHistory([]);
    setHistoryError(null);
    setFlags([]);
    setFlagSuccess(null);
    setFlagError(null);
    setAnalyzeError(null);
  }

  async function handleAnalyzeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setAnalyzeError(null);
    setFlagSuccess(null);
    setFlagError(null);
    setAnalyzing(true);
    try {
      const data = await analyzeContent(token, inputType, content.trim());
      setResult(data);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleFlagSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !result) return;
    setFlagError(null);
    setFlagSuccess(null);
    setFlagging(true);
    try {
      const created = await createFlag(token, result.submission_id, flagReason.trim());
      setFlagSuccess(`Flag submitted (${created.status}).`);
      setFlagReason("");
    } catch (err) {
      setFlagError(err instanceof Error ? err.message : "Could not submit flag.");
    } finally {
      setFlagging(false);
    }
  }

  async function handleModerate(flagId: string, status: "verified" | "dismissed") {
    if (!token) return;
    setModeratingId(flagId);
    setFlagsError(null);
    try {
      const updated = await moderateFlag(token, flagId, status);
      setFlags((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setFlagsError(err instanceof Error ? err.message : "Moderation update failed.");
    } finally {
      setModeratingId(null);
    }
  }

  const isHealthy = health?.status === "ok";
  const verdictMeta = result ? verdictStyles(result.verdict) : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">SafeReply LK</h1>
            <p className="text-xs text-slate-400">
              Sri Lankan SMS, URL &amp; APK scam risk checker
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                isHealthy
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-300"
              }`}
            >
              API: {health ? `${health.status} (${health.db})` : "checking..."}
            </span>
            {user && (
              <>
                <span className="text-xs text-slate-300">
                  {user.email}{" "}
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 uppercase text-slate-400">
                    {user.role}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-md border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800"
                >
                  Sign out
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        {!token || !user ? (
          <section className="mx-auto max-w-md rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-lg">
            <div className="mb-5 flex gap-2 rounded-lg bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError(null);
                }}
                className={`flex-1 rounded-md py-2 text-sm font-medium transition ${
                  authMode === "login"
                    ? "bg-sky-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setAuthError(null);
                  setAuthNotice(null);
                }}
                className={`flex-1 rounded-md py-2 text-sm font-medium transition ${
                  authMode === "register"
                    ? "bg-sky-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Create account
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="mb-1 block text-xs font-medium text-slate-300">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label
                  htmlFor="password"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Password {authMode === "register" && "(min 8 characters)"}
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={authMode === "register" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>

              {authError && (
                <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {authError}
                </p>
              )}
              {authNotice && (
                <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                  {authNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
              >
                {authLoading
                  ? "Please wait..."
                  : authMode === "login"
                    ? "Sign in"
                    : "Register"}
              </button>
            </form>
          </section>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab("analyze")}
                className={`rounded-lg px-4 py-2 text-sm font-medium ${
                  tab === "analyze"
                    ? "bg-sky-600 text-white"
                    : "border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                Analyzer
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("history");
                  if (token) void refreshHistory(token);
                }}
                className={`rounded-lg px-4 py-2 text-sm font-medium ${
                  tab === "history"
                    ? "bg-sky-600 text-white"
                    : "border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                Scan History
              </button>
              {user.role === "admin" && (
                <button
                  type="button"
                  onClick={() => {
                    setTab("flags");
                    if (token) void refreshFlags(token);
                  }}
                  className={`rounded-lg px-4 py-2 text-sm font-medium ${
                    tab === "flags"
                      ? "bg-sky-600 text-white"
                      : "border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  Moderation Queue
                </button>
              )}
            </div>

            {tab === "analyze" && (
              <div className="space-y-6">
                <section className="rounded-xl border border-slate-800 bg-slate-900 p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-medium text-white">Analyze Suspicious Content</h2>
                    <div className="flex flex-wrap gap-2">
                      {SAMPLES.map((sample) => (
                        <button
                          key={sample.label}
                          type="button"
                          onClick={() => {
                            setInputType(sample.type);
                            setContent(sample.content);
                          }}
                          className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 hover:border-sky-500 hover:text-white"
                        >
                          Try: {sample.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form onSubmit={handleAnalyzeSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="inputType"
                        className="mb-1 block text-xs font-medium text-slate-300"
                      >
                        Input type
                      </label>
                      <select
                        id="inputType"
                        value={inputType}
                        onChange={(e) => setInputType(e.target.value as InputType)}
                        className="w-full max-w-xs rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                      >
                        <option value="text">SMS / WhatsApp Message</option>
                        <option value="url">URL / Link</option>
                        <option value="apk">APK Permissions Text</option>
                        <option value="image">Image Text (Mock OCR)</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="content"
                        className="mb-1 block text-xs font-medium text-slate-300"
                      >
                        Content to inspect
                      </label>
                      <textarea
                        id="content"
                        required
                        rows={5}
                        maxLength={10000}
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder={
                          inputType === "image"
                            ? "Paste extracted screenshot text (image OCR currently uses mock adapter)..."
                            : "Paste the SMS, link, or APK permission list here..."
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                      />
                      <p className="mt-1 text-xs text-slate-500">
                        Only a salted SHA-256 hash and short preview are stored—avoid pasting real
                        passwords or full bank account numbers.
                      </p>
                    </div>

                    {analyzeError && (
                      <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                        {analyzeError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={analyzing || !content.trim()}
                      className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                    >
                      {analyzing ? "Analyzing..." : "Analyze Risk"}
                    </button>
                  </form>
                </section>

                {result && verdictMeta && (
                  <section className="space-y-5 rounded-xl border border-slate-800 bg-slate-900 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-wider text-slate-400">
                          Risk Assessment
                        </p>
                        <p className="mt-1 text-3xl font-bold text-white">
                          {result.risk_score}
                          <span className="text-base font-normal text-slate-400"> / 100</span>
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-3 py-1 text-sm font-medium ${verdictMeta.badge}`}
                      >
                        {verdictMeta.label}
                      </span>
                    </div>

                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all ${verdictMeta.bar}`}
                        style={{ width: `${result.risk_score}%` }}
                      />
                    </div>

                    <div>
                      <h3 className="text-xs font-medium uppercase tracking-wider text-slate-400">
                        Explanation
                      </h3>
                      <p className="mt-1 text-sm text-slate-200">{result.explanation}</p>
                    </div>

                    {result.matched_rules.length > 0 && (
                      <div>
                        <h3 className="text-xs font-medium uppercase tracking-wider text-slate-400">
                          Matched Rules
                        </h3>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {result.matched_rules.map((rule) => (
                            <span
                              key={rule}
                              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-sky-300"
                            >
                              {rule}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
                      <h3 className="text-sm font-medium text-white">Flag this result</h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Report a confirmed scam or false positive for admin review.
                      </p>
                      <form onSubmit={handleFlagSubmit} className="mt-3 flex flex-wrap gap-2">
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={255}
                          value={flagReason}
                          onChange={(e) => setFlagReason(e.target.value)}
                          placeholder="e.g. Received via WhatsApp impersonating BOC"
                          className="min-w-60 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                        />
                        <button
                          type="submit"
                          disabled={flagging}
                          className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-sm font-medium text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                        >
                          {flagging ? "Submitting..." : "Submit Flag"}
                        </button>
                      </form>
                      {flagError && <p className="mt-2 text-xs text-red-300">{flagError}</p>}
                      {flagSuccess && (
                        <p className="mt-2 text-xs text-emerald-300">{flagSuccess}</p>
                      )}
                    </div>

                    <p className="truncate font-mono text-[11px] text-slate-500">
                      submission_id: {result.submission_id} • hash: {result.content_hash}
                    </p>
                  </section>
                )}
              </div>
            )}

            {tab === "history" && (
              <section className="rounded-xl border border-slate-800 bg-slate-900 p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-medium text-white">Your Scan History</h2>
                  <button
                    type="button"
                    onClick={() => token && void refreshHistory(token)}
                    disabled={historyLoading}
                    className="rounded-md border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                  >
                    {historyLoading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>

                {historyError && (
                  <p className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {historyError}
                  </p>
                )}

                {history.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    {historyLoading
                      ? "Loading history..."
                      : "No scans yet. Run your first check in Analyzer."}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {history.map((item) => {
                      const meta = verdictStyles(item.verdict);
                      return (
                        <article
                          key={item.submission_id}
                          className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-xs font-medium ${meta.badge}`}
                              >
                                {meta.label} ({item.risk_score}/100)
                              </span>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] uppercase text-slate-300">
                                {item.input_type}
                              </span>
                            </div>
                            <span className="text-xs text-slate-500">
                              {new Date(item.created_at).toLocaleString()}
                            </span>
                          </div>

                          <p className="text-sm text-slate-200">{item.extracted_preview}</p>
                          <p className="text-xs text-slate-400">{item.explanation}</p>

                          {item.matched_rules.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {item.matched_rules.map((rule) => (
                                <span
                                  key={`${item.submission_id}-${rule}`}
                                  className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-sky-300"
                                >
                                  {rule}
                                </span>
                              ))}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {tab === "flags" && user.role === "admin" && (
              <section className="rounded-xl border border-slate-800 bg-slate-900 p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-medium text-white">Community Flag Queue</h2>
                  <button
                    type="button"
                    onClick={() => token && void refreshFlags(token)}
                    disabled={flagsLoading}
                    className="rounded-md border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                  >
                    {flagsLoading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>

                {flagsError && (
                  <p className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {flagsError}
                  </p>
                )}

                {flags.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    {flagsLoading ? "Loading flags..." : "No community flags yet."}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {flags.map((flag) => (
                      <div
                        key={flag.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 p-4"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${flagStatusBadge(
                                flag.status,
                              )}`}
                            >
                              {flag.status}
                            </span>
                            <span className="truncate font-mono text-[11px] text-slate-500">
                              submission: {flag.submission_id}
                            </span>
                          </div>
                          <p className="text-sm text-slate-200">{flag.reason}</p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={moderatingId === flag.id || flag.status === "verified"}
                            onClick={() => void handleModerate(flag.id, "verified")}
                            className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40"
                          >
                            Verify
                          </button>
                          <button
                            type="button"
                            disabled={moderatingId === flag.id || flag.status === "dismissed"}
                            onClick={() => void handleModerate(flag.id, "dismissed")}
                            className="rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
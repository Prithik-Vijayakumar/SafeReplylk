import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  analyzeContent,
  createFlag,
  deleteHistoryScan,
  fetchHealth,
  fetchMe,
  listFlags,
  listHistory,
  loginUser,
  moderateFlag,
  registerUser,
  type AnalysisResult,
  type FlagItem,
  type HealthStatus,
  type InputType,
  type SubmissionHistoryItem,
  type User,
} from "./api";
import { Brand, Icon } from "./components/Primitives";
import { AuthScreen } from "./components/AuthScreen";
import { AnalyzerView } from "./components/AnalyzerView";
import { HistoryView } from "./components/HistoryView";
import { ModerationView } from "./components/ModerationView";
import "./App.css";

const TOKEN_KEY = "safereply_access_token";
const historyPageSize = () => {
  if (!window.matchMedia("(max-width: 640px)").matches) return 20;
  return 1;
};
const samples: { label: string; type: InputType; content: string }[] = [
  { label: "Bank OTP SMS", type: "text", content: "Urgent: BOC account suspended, share your OTP immediately at http://verify-boc.xyz" },
  { label: "Shortened prize URL", type: "url", content: "http://bit.ly/claim-free-prize" },
  { label: "Risky APK permissions", type: "apk", content: "Manifest requests READ_SMS, RECEIVE_SMS, and BIND_ACCESSIBILITY_SERVICE" },
];

function RequireAuth({ token, user, children }: { token: string | null; user: User | null; children: ReactNode }) {
  const location = useLocation();
  if (!token || !user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/auth?next=${encodeURIComponent(next)}`} replace />;
  }
  return <>{children}</>;
}

function SessionLoading() {
  return (
    <main className="session-loading" role="status" aria-live="polite">
      <span className="session-loading-mark"><Icon name="shield" size={24} /></span>
      <strong>SafeReply LK</strong>
      <p>Restoring your secure session…</p>
    </main>
  );
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(() => !localStorage.getItem(TOKEN_KEY));
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [inputType, setInputType] = useState<InputType>("text");
  const [content, setContent] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const [flagReason, setFlagReason] = useState("");
  const [flagging, setFlagging] = useState(false);
  const [flagError, setFlagError] = useState<string | null>(null);
  const [flagSuccess, setFlagSuccess] = useState<string | null>(null);

  const [history, setHistory] = useState<SubmissionHistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLimit, setHistoryLimit] = useState(20);
  const [historyOffset, setHistoryOffset] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [flags, setFlags] = useState<FlagItem[]>([]);
  const [flagsLoading, setFlagsLoading] = useState(false);
  const [flagsError, setFlagsError] = useState<string | null>(null);
  const [moderatingId, setModeratingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((v) => { if (active) setHealth(v); })
      .catch(() => { if (active) setHealth({ status: "offline", db: "unknown" }); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setAuthReady(true);
      return;
    }
    let active = true;
    fetchMe(token)
      .then((v) => {
        if (!active) return;
        setUser(v);
        setAuthReady(true);
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setUser(null);
        setAuthReady(true);
      });
    return () => { active = false; };
  }, [token]);

  async function refreshHistory(t: string, offset = 0) {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const limit = historyPageSize();
      const page = await listHistory(t, limit, offset);
      setHistory(page.items);
      setHistoryTotal(page.total);
      setHistoryLimit(page.limit);
      setHistoryOffset(page.offset);
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : "Could not load scan history.");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleDeleteScan(scanId: string) {
    if (!token) return;
    setDeletingId(scanId);
    setHistoryError(null);
    try {
      await deleteHistoryScan(token, scanId);
      if (history.length === 1 && historyOffset > 0) {
        await refreshHistory(token, Math.max(0, historyOffset - historyLimit));
        return;
      }
      setHistory((prev) => prev.filter((item) => item.scan_id !== scanId));
      setHistoryTotal((prev) => Math.max(0, prev - 1));
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : "Could not delete scan.");
    } finally {
      setDeletingId(null);
    }
  }

  async function refreshFlags(t: string) {
    setFlagsLoading(true);
    setFlagsError(null);
    try {
      setFlags(await listFlags(t));
    } catch (e) {
      setFlagsError(e instanceof Error ? e.message : "Could not load flags.");
    } finally {
      setFlagsLoading(false);
    }
  }

  useEffect(() => {
    if (location.pathname === "/history" && token && user) {
      void refreshHistory(token);
    }
    if (location.pathname === "/moderation" && token && user?.role === "admin") {
      void refreshFlags(token);
    }
  }, [location.pathname, token, user]);

  async function submitAuth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      if (authMode === "register") {
        await registerUser(email.trim(), password, privacyAccepted);
        setAuthNotice("Account created. Sign in with your new credentials.");
        setAuthMode("login");
        setPassword("");
        setPrivacyAccepted(false);
      } else {
        const v = await loginUser(email.trim(), password);
        localStorage.setItem(TOKEN_KEY, v.access_token);
        setToken(v.access_token);
        setUser(await fetchMe(v.access_token));
        setPassword("");
        const requestedPath = new URLSearchParams(location.search).get("next");
        const destination = requestedPath?.startsWith("/") && !requestedPath.startsWith("//")
          ? requestedPath
          : "/analyze";
        navigate(destination, { replace: true });
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setResult(null);
    setHistory([]);
    setHistoryTotal(0);
    setHistoryError(null);
    setFlags([]);
    setFlagSuccess(null);
    setFlagError(null);
    setAnalyzeError(null);
    setPrivacyAccepted(false);
    navigate("/analyze");
  }

  async function submitAnalysis(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAnalyzeError(null);
    setFlagSuccess(null);
    setFlagError(null);
    setAnalyzing(true);
    try {
      setResult(await analyzeContent(token ?? undefined, inputType, content.trim()));
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function submitFlag(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || !result?.scan_id) return;
    setFlagError(null);
    setFlagSuccess(null);
    setFlagging(true);
    try {
      const v = await createFlag(token, result.scan_id, flagReason.trim());
      setFlagSuccess(`Flag submitted (${v.status}).`);
      setFlagReason("");
    } catch (err) {
      setFlagError(err instanceof Error ? err.message : "Could not submit flag.");
    } finally {
      setFlagging(false);
    }
  }

  async function moderate(id: string, status: "verified" | "dismissed") {
    if (!token) return;
    setModeratingId(id);
    setFlagsError(null);
    try {
      const v = await moderateFlag(token, id, status);
      setFlags((prev) => prev.map((f) => (f.id === v.id ? v : f)));
    } catch (err) {
      setFlagsError(err instanceof Error ? err.message : "Moderation update failed.");
    } finally {
      setModeratingId(null);
    }
  }

  if (!authReady) {
    return <SessionLoading />;
  }

  if (location.pathname === "/auth" && (!token || !user)) {
    return (
      <AuthScreen
        mode={authMode}
        setMode={setAuthMode}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        privacyAccepted={privacyAccepted}
        setPrivacyAccepted={setPrivacyAccepted}
        loading={authLoading}
        error={authError}
        notice={authNotice}
        onSubmit={submitAuth}
        health={health}
      />
    );
  }
  if (location.pathname === "/auth" && token && user) {
    return <Navigate to="/analyze" replace />;
  }

  const online = health?.status === "ok";
  const heading =
    location.pathname === "/history"
      ? { title: "Your scan history", desc: "A private record of your recent security checks." }
      : location.pathname === "/moderation"
        ? { title: "Community review", desc: "Review community reports and update their status." }
        : { title: "Check before you trust.", desc: "Inspect a message, link, or permission list for common scam signals." };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
          <div className="topbar-right">
            <span className={`health-pill ${online ? "is-online" : "is-offline"}`}>
              <i /> API {health ? (online ? "Operational" : "Offline") : "Checking"}
            </span>
            {user ? (
              <>
                <span className="user-chip">
                  <span className="avatar">{user.email.slice(0, 1).toUpperCase()}</span>
                  <span className="user-email">{user.email}</span>
                  <b>{user.role}</b>
                </span>
                <button className="icon-button logout-button" onClick={logout} aria-label="Sign out" title="Sign out">
                  <Icon name="logout" /> <span>Sign out</span>
                </button>
              </>
            ) : (
              <button className="primary-button" onClick={() => navigate("/auth")}>
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="workspace">
        <aside className="sidebar">
          <div className="side-label">WORKSPACE</div>
          <NavLink to="/analyze" className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
            <Icon name="scan" />
            <span>Analyzer</span>
          </NavLink>
          {user && (
            <NavLink to="/history" className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
              <Icon name="clock" />
              <span>Scan history</span>
            </NavLink>
          )}
          {user?.role === "admin" && (
            <NavLink to="/moderation" className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
              <Icon name="shield" />
              <span>Moderation queue</span>
              <span className="nav-dot" />
            </NavLink>
          )}
          <div className="sidebar-note">
            <span className="note-icon"><Icon name="lock" /></span>
            <b>Your safety, in focus.</b>
            <p>{user ? "Check suspicious content before you act." : "Guest mode: scans aren’t saved to history."}</p>
            <span className="region-tag">SRI LANKA · LK</span>
          </div>
          <div className="sidebar-foot">
            <span className="tiny-shield"><Icon name="shield" /></span>
            <span>Privacy-first analysis</span>
          </div>
        </aside>
        <main className="main-content" data-page={location.pathname}>
          <div className="page-heading">
            <div>
              <div className="eyebrow">PERSONAL SECURITY WORKSPACE</div>
              <h1>{heading.title}</h1>
              <p>{heading.desc}</p>
            </div>
            <span className="region-tag heading-region"><span className="flag-dot" /> SRI LANKA</span>
          </div>
          <Routes>
            <Route path="/" element={<Navigate to="/analyze" replace />} />
            <Route path="/auth" element={<Navigate to="/analyze" replace />} />
            <Route
              path="/analyze"
              element={
                <AnalyzerView
                  inputType={inputType}
                  setInputType={setInputType}
                  content={content}
                  setContent={setContent}
                  samples={samples}
                  analyzing={analyzing}
                  error={analyzeError}
                  onSubmit={submitAnalysis}
                  result={result}
                  flagReason={flagReason}
                  setFlagReason={setFlagReason}
                  flagging={flagging}
                  flagError={flagError}
                  flagSuccess={flagSuccess}
                  onFlagSubmit={submitFlag}
                />
              }
            />
            <Route
              path="/history"
              element={
                <RequireAuth token={token} user={user}>
                  <HistoryView
                    history={history}
                    total={historyTotal}
                    limit={historyLimit}
                    offset={historyOffset}
                    loading={historyLoading}
                    deletingId={deletingId}
                    error={historyError}
                    onRefresh={() => token && void refreshHistory(token)}
                    onDelete={(scanId) => void handleDeleteScan(scanId)}
                    onPageChange={(offset) => token && void refreshHistory(token, offset)}
                  />
                </RequireAuth>
              }
            />
            <Route
              path="/moderation"
              element={
                <RequireAuth token={token} user={user}>
                  {user?.role === "admin" ? (
                  <ModerationView
                    flags={flags}
                    loading={flagsLoading}
                    error={flagsError}
                    onRefresh={() => token && void refreshFlags(token)}
                    onModerate={moderate}
                    moderatingId={moderatingId}
                  />
                  ) : (
                    <Navigate to="/analyze" replace />
                  )}
                </RequireAuth>
              }
            />
            <Route
              path="*"
              element={
                <section className="panel route-not-found">
                  <span className="eyebrow">404 · PAGE NOT FOUND</span>
                  <h2>This SafeReply page doesn’t exist.</h2>
                  <p>Check the address or return to the analyzer.</p>
                  <button className="primary-button" onClick={() => navigate("/analyze", { replace: true })}>
                    Go to analyzer <Icon name="arrow" />
                  </button>
                </section>
              }
            />
          </Routes>
          <footer className="app-footer">
            <span>SafeReply LK <span>·</span> Scam signals, made clearer.</span>
            <span>Rule-based assessment · Always verify directly with your bank</span>
          </footer>
        </main>
      </div>
    </div>
  );
}

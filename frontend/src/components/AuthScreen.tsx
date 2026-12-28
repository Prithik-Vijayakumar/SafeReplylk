import type { FormEvent } from "react";
import type { HealthStatus } from "../api";
import { Brand, Icon } from "./Primitives";

export function AuthScreen({
  mode,
  setMode,
  email,
  setEmail,
  password,
  setPassword,
  privacyAccepted,
  setPrivacyAccepted,
  loading,
  error,
  notice,
  onSubmit,
  health,
}: {
  mode: "login" | "register";
  setMode: (v: "login" | "register") => void;
  email: string;
  setEmail: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  privacyAccepted: boolean;
  setPrivacyAccepted: (v: boolean) => void;
  loading: boolean;
  error: string | null;
  notice: string | null;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  health: HealthStatus | null;
}) {
  const rows = [
    { icon: "message", title: "SMS & WhatsApp scams", text: "Spot urgent requests, OTP lures and bank impersonation." },
    { icon: "link", title: "Suspicious links", text: "Check risky domains, shortened URLs and raw IPs." },
    { icon: "apk", title: "APK permissions", text: "Review pasted permission lists for sensitive access." },
  ];

  return (
    <main className="auth-page">
      <header className="auth-top">
        <Brand />
        <span className={`health-pill ${health?.status === "ok" ? "is-online" : "is-offline"}`}>
          <i /> API {health ? (health.status === "ok" ? "Operational" : "Offline") : "Checking"}
        </span>
      </header>
      <div className="auth-layout">
        <section className="auth-story">
          <div className="eyebrow light-eyebrow"><span className="flag-dot" /> BUILT FOR EVERYDAY DIGITAL SAFETY</div>
          <h1>Pause. Check.<br /><span>Reply with confidence.</span></h1>
          <p className="auth-intro">A clearer way to inspect suspicious messages and links before they put your information at risk.</p>
          <div className="feature-list">
            {rows.map((r) => (
              <article className="feature-row" key={r.title}>
                <span className="feature-icon"><Icon name={r.icon} /></span>
                <div><b>{r.title}</b><p>{r.text}</p></div>
                <Icon name="arrow" size={16} />
              </article>
            ))}
          </div>
          <div className="privacy-callout">
            <Icon name="lock" />
            <div><b>Privacy by design</b><p>We store a peppered SHA-256 hash and a preview of up to 280 characters. Avoid pasting real passwords or full bank account numbers.</p></div>
          </div>
          <div className="auth-country">SRI LANKA <span>·</span> LOCAL SCAM SIGNALS <span>·</span> PERSONAL SECURITY</div>
        </section>
        <section className="auth-card-wrap">
          <div className={`auth-card mode-${mode}`}>
            <div className="auth-card-head">
              <span className="auth-icon"><Icon name={mode === "login" ? "lock" : "spark"} /></span>
              <div className="eyebrow">SECURE ACCESS</div>
              <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
              <p>{mode === "login" ? "Sign in to check and manage your scans." : "Start building safer digital habits."}</p>
            </div>
            <div className="auth-tabs">
              <button type="button" className={mode === "login" ? "selected" : ""} onClick={() => setMode("login")}>Sign in</button>
              <button type="button" className={mode === "register" ? "selected" : ""} onClick={() => setMode("register")}>Create account</button>
            </div>
            <form onSubmit={onSubmit} className={`auth-form mode-${mode}`}>
              <label>
                Email address
                <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </label>
              <label>
                Password
                <input
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "register" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"}
                />
              </label>
              <div className="privacy-consent-slot">
                {mode === "register" && (
                  <label className="privacy-consent">
                    <input
                      type="checkbox"
                      required
                      checked={privacyAccepted}
                      onChange={(e) => setPrivacyAccepted(e.target.checked)}
                    />
                    <span>I accept the privacy notice and understand that a content hash and a preview of up to 280 characters are stored.</span>
                  </label>
                )}
              </div>
              {error && <p className="feedback error">{error}</p>}
              {notice && <p className="feedback success">{notice}</p>}
              <button className="primary-button full-button" disabled={loading || (mode === "register" && !privacyAccepted)}>
                {loading ? "Please wait…" : mode === "login" ? "Sign in securely" : "Create account"}
                <Icon name="arrow" />
              </button>
            </form>
            <p className="auth-foot"><Icon name="shield" size={14} /> Your scans are scoped to your account.</p>
          </div>
          <p className="auth-disclaimer">Rule based indicators help inform your next step. Verify directly with the bank or service.</p>
        </section>
      </div>
    </main>
  );
}

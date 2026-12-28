import { useState, type FormEvent } from "react";
import type { AnalysisResult, InputType, Verdict } from "../api";
import { CopyValue, Icon, RuleChips, StatusBadge } from "./Primitives";

const MAX_CONTENT_LENGTH = 4000;
const choices: { type: InputType; name: string; desc: string; icon: string }[] = [
  { type: "text", name: "Message", desc: "SMS / WhatsApp", icon: "message" },
  { type: "url", name: "Link", desc: "Web address", icon: "link" },
  { type: "apk", name: "Permissions", desc: "Pasted APK text", icon: "apk" },
  { type: "image", name: "Screenshot text", desc: "Mock OCR", icon: "image" },
];

function safetyTip(v: Verdict) {
  if (v === "high_risk") return "Do not reply, open links, or share credentials. Never share an OTP, even with someone claiming to be your bank.";
  if (v === "suspicious") return "Pause before acting. Open your bank’s official app or type its known website address yourself to verify.";
  return "No known signals matched. Stay cautious: verify unexpected requests and never share your OTP or PIN.";
}

export function AnalyzerView({
  inputType,
  setInputType,
  content,
  setContent,
  samples,
  analyzing,
  error,
  onSubmit,
  result,
  flagReason,
  setFlagReason,
  flagging,
  flagError,
  flagSuccess,
  onFlagSubmit,
}: {
  inputType: InputType;
  setInputType: (v: InputType) => void;
  content: string;
  setContent: (v: string) => void;
  samples: { label: string; type: InputType; content: string }[];
  analyzing: boolean;
  error: string | null;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  result: AnalysisResult | null;
  flagReason: string;
  setFlagReason: (v: string) => void;
  flagging: boolean;
  flagError: string | null;
  flagSuccess: string | null;
  onFlagSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const [copied, setCopied] = useState("");

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  }

  const verdict = result?.verdict;
  const color = verdict === "high_risk" ? "#dc454d" : verdict === "suspicious" ? "#c47a12" : "#07866f";
  const circumference = 2 * Math.PI * 46;

  return (
    <div className="analyzer-grid">
      <section className="panel input-panel">
        <div className="panel-heading">
          <div><div className="eyebrow">NEW CHECK</div><h2>What would you like to inspect?</h2></div>
          <span className="step-number">01</span>
        </div>
        <div className="choice-grid" role="group" aria-label="Choose content type">
          {choices.map((c) => (
            <button
              key={c.type}
              type="button"
              aria-pressed={inputType === c.type}
              className={`choice-card ${inputType === c.type ? "chosen" : ""}`}
              onClick={() => setInputType(c.type)}
            >
              <span className="choice-icon"><Icon name={c.icon} /></span>
              <span className="choice-title">{c.name}</span>
              <span className="choice-desc">{c.desc}</span>
              {inputType === c.type && <i className="choice-check"><Icon name="check" size={12} /></i>}
            </button>
          ))}
        </div>
        <div className="input-label-row">
          <label htmlFor="scan-content">Paste content to inspect</label>
          <span>Up to 4,000 characters</span>
        </div>
        <textarea
          id="scan-content"
          className="scan-textarea"
          value={content}
          onChange={(e) => setContent(e.target.value.slice(0, MAX_CONTENT_LENGTH))}
          maxLength={MAX_CONTENT_LENGTH}
          rows={5}
          placeholder={
            inputType === "image"
              ? "Paste text extracted from your screenshot… (mock OCR; image uploads are not available)"
              : inputType === "apk"
                ? "Paste the APK permission list here… (permission text only; file upload is not available)"
                : inputType === "url"
                  ? "Paste a suspicious website address…"
                  : "Paste the SMS or WhatsApp message here…"
          }
        />
        <div className="textarea-meta">
          <span>
            {inputType === "image"
              ? "Mock OCR · pasted screenshot text only"
              : inputType === "apk"
                ? "Pasted permissions text · no APK file upload"
                : "Your content is analyzed for common scam signals"}
            <b>{content.length.toLocaleString()} / 4,000</b>
          </span>
        </div>
        <div className="mobile-samples" aria-label="Try a sample message">
          <span>TRY SAMPLE</span>
          {samples.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => { setInputType(sample.type); setContent(sample.content); }}
            >
              {sample.label}
            </button>
          ))}
        </div>
        <p className="privacy-note">
          <Icon name="lock" size={15} />
          <span>Only a <b>peppered SHA-256 hash</b> and a preview of up to 280 characters are stored. Don’t paste real passwords or full bank account numbers.</span>
        </p>
        {error && <p className="feedback error">{error}</p>}
        <div className="submit-row">
          <button className="primary-button" disabled={analyzing || !content.trim()} type="submit" form="scan-form">
            {analyzing ? "Checking signals…" : "Analyze content"}
            <Icon name="arrow" />
          </button>
          <button className="text-button" type="button" onClick={() => setContent("")} disabled={!content}>
            Clear text
          </button>
        </div>
        <form id="scan-form" onSubmit={onSubmit} />
      </section>

      <section className="panel assessment-panel">
        <div className="assessment-top">
          <div><div className="eyebrow">ASSESSMENT</div><h2>Risk overview</h2></div>
          <span className="step-number">02</span>
        </div>
        {!result ? (
          <div className="assessment-empty">
            <div className="empty-art">
              <span className="art-orbit orbit-one" />
              <span className="art-orbit orbit-two" />
              <span className="art-shield"><Icon name="shield" size={34} /></span>
              <span className="art-spark spark-a">✦</span>
              <span className="art-spark spark-b">✧</span>
            </div>
            <h3>Your result will appear here</h3>
            <p>Run a check to see the risk score, matched signals, and practical next steps.</p>
            <div className="empty-divider" />
            <div className="try-heading"><Icon name="spark" size={15} /> TRY A SAMPLE</div>
            <div className="sample-list">
              {samples.map((s) => (
                <button key={s.label} type="button" onClick={() => { setInputType(s.type); setContent(s.content); }}>
                  <span>{s.label}</span>
                  <Icon name="arrow" size={15} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="result-content">
            <div className="result-summary">
              <div className="gauge-wrap">
                <svg viewBox="0 0 120 120" className="score-gauge" role="img" aria-label={`Risk score ${result.risk_score} out of 100`}>
                  <circle cx="60" cy="60" r="46" className="gauge-track" />
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    className="gauge-value"
                    style={{
                      stroke: color,
                      strokeDasharray: circumference,
                      strokeDashoffset: circumference * (1 - result.risk_score / 100),
                    }}
                    transform="rotate(-90 60 60)"
                  />
                </svg>
                <div className="gauge-label"><strong>{result.risk_score}</strong><span>of 100</span></div>
              </div>
              <div className="result-verdict">
                <StatusBadge verdict={result.verdict} />
                <p>Risk score</p>
                <span className="result-score-mini">{result.risk_score}<small> / 100</small></span>
              </div>
            </div>
            <div className={`tip-box ${result.verdict}`}>
              <span className="tip-icon"><Icon name="shield" size={18} /></span>
              <div><b>Recommended next step</b><p>{safetyTip(result.verdict)}</p></div>
            </div>
            <div className="result-block">
              <div className="block-title">What we found</div>
              <p className="explanation">{result.explanation}</p>
            </div>
            <div className="result-block">
              <div className="block-title">Matched signals <span>{result.matched_rules.length}</span></div>
              <RuleChips rules={result.matched_rules} />
            </div>
            <div className="result-meta">
              <CopyValue
                label="Scan ID"
                value={result.scan_id ?? "Guest scan (not saved)"}
                copied={copied === "Scan ID"}
                onCopy={copy}
              />
              <CopyValue label="Content hash" value={result.content_hash} copied={copied === "Content hash"} onCopy={copy} />
            </div>
            <div className="flag-box">
              <div className="flag-title">
                <span><Icon name="shield" size={17} /></span>
                <div><b>Help keep the community safer</b><p>Report a scam or a false positive for review.</p></div>
              </div>
              <form onSubmit={onFlagSubmit} className="flag-form">
                <label className="sr-only" htmlFor="flag-reason">Flag reason</label>
                <input
                  id="flag-reason"
                  required
                  minLength={3}
                  maxLength={255}
                  value={flagReason}
                  onChange={(e) => setFlagReason(e.target.value)}
                  placeholder="Why are you flagging this?"
                />
                <button className="secondary-button" disabled={flagging || !result.scan_id}>
                  {flagging ? "Sending…" : "Submit flag"}
                </button>
              </form>
              {!result.scan_id && <p className="feedback">Sign in to save scans and submit community flags.</p>}
              {flagError && <p className="feedback error">{flagError}</p>}
              {flagSuccess && <p className="feedback success">{flagSuccess}</p>}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

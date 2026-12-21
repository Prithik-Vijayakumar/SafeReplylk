import { useEffect, useState } from "react";

type HealthState = {
  status: string;
  db: string;
};

export default function App() {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/health")
      .then((res) =>
        res.json().then((data: HealthState) => ({ ok: res.ok, data })),
      )
      .then(({ ok, data }) => {
        if (!ok) {
          setError(`Degraded (${data.db ?? "unknown"})`);
        }
        setHealth(data);
      })
      .catch(() => setError("Unable to reach backend /health"));
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-lg">
        <h1 className="text-2xl font-bold tracking-tight">SafeReply LK</h1>
        <p className="mt-2 text-sm text-slate-400">
          Block 1 foundation is running. Static anti-scam scanner lands in Block 2–3.
        </p>

        <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">API Status</span>
            <span
              className={
                error
                  ? "font-semibold text-amber-400"
                  : health
                    ? "font-semibold text-emerald-400"
                    : "text-slate-400"
              }
            >
              {error ? error : health ? `${health.status} (db: ${health.db})` : "Checking..."}
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
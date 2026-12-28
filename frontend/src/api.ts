export type InputType = "text" | "url" | "apk" | "image";
export type Verdict = "low" | "suspicious" | "high_risk";
export type Severity = "low" | "medium" | "high" | "critical";
export type FlagStatus = "pending" | "verified" | "dismissed";

export interface HealthStatus {
  status: string;
  db: string;
}

export interface User {
  id: string;
  email: string;
  role: string;
  is_active: boolean;
  privacy_notice_accepted_at?: string | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  role: string;
}

export interface AnalysisResult {
  scan_id: string | null;
  content_hash: string;
  risk_score: number;
  verdict: Verdict;
  severity?: Severity;
  matched_rules: string[];
  explanation: string;
  sanitized_preview?: string;
}

export interface FlagItem {
  id: string;
  scan_id: string | null;
  reason: string;
  status: FlagStatus;
}

function extractErrorMessage(data: unknown, fallback: string): string {
  if (typeof data === "object" && data !== null && "detail" in data) {
    const detail = (data as { detail: unknown }).detail;
    if (typeof detail === "string") {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0];
      if (typeof first === "object" && first !== null && "msg" in first) {
        return String((first as { msg: unknown }).msg);
      }
    }
  }
  return fallback;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(path, { ...options, headers });
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error(extractErrorMessage(data, "Too many requests. Please wait and try again."));
    }
    throw new Error(extractErrorMessage(data, `Request failed (${response.status})`));
  }
  return data as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const response = await fetch("/health");
  return (await response.json()) as HealthStatus;
}

export function registerUser(
  email: string,
  password: string,
  privacyNoticeAccepted: boolean,
): Promise<User> {
  return apiRequest<User>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
      privacy_notice_accepted: privacyNoticeAccepted,
    }),
  });
}

export function loginUser(email: string, password: string): Promise<TokenResponse> {
  return apiRequest<TokenResponse>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function fetchMe(token: string): Promise<User> {
  return apiRequest<User>("/api/v1/auth/me", { method: "GET" }, token);
}

export function analyzeContent(
  token: string | undefined,
  inputType: InputType,
  content: string,
): Promise<AnalysisResult> {
  return apiRequest<AnalysisResult>(
    "/api/v1/analyze",
    {
      method: "POST",
      body: JSON.stringify({ input_type: inputType, content }),
    },
    token,
  );
}

export function createFlag(
  token: string,
  scanId: string,
  reason: string,
): Promise<FlagItem> {
  return apiRequest<FlagItem>(
    "/api/v1/flags",
    {
      method: "POST",
      body: JSON.stringify({ scan_id: scanId, reason }),
    },
    token,
  );
}

export function listFlags(token: string): Promise<FlagItem[]> {
  return apiRequest<FlagItem[]>("/api/v1/flags", { method: "GET" }, token);
}

export function moderateFlag(
  token: string,
  flagId: string,
  status: "verified" | "dismissed",
): Promise<FlagItem> {
  return apiRequest<FlagItem>(
    `/api/v1/flags/${flagId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    },
    token,
  );
}

export interface SubmissionHistoryItem {
  scan_id: string;
  input_type: InputType;
  content_hash: string;
  sanitized_preview: string;
  risk_score: number;
  verdict: Verdict;
  matched_rules: string[];
  explanation: string;
  created_at: string;
}

export interface HistoryPageResponse {
  items: SubmissionHistoryItem[];
  total: number;
  limit: number;
  offset: number;
}

export function listHistory(
  token: string,
  limit = 20,
  offset = 0,
): Promise<HistoryPageResponse> {
  return apiRequest<HistoryPageResponse>(
    `/api/v1/history?limit=${limit}&offset=${offset}`,
    { method: "GET" },
    token,
  );
}

export function deleteHistoryScan(token: string, scanId: string): Promise<void> {
  return apiRequest<void>(
    `/api/v1/history/${scanId}`,
    { method: "DELETE" },
    token,
  );
}
export type InputType = "text" | "url" | "apk" | "image";
export type Verdict = "low" | "suspicious" | "high_risk";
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
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  role: string;
}

export interface AnalysisResult {
  submission_id: string;
  content_hash: string;
  risk_score: number;
  verdict: Verdict;
  matched_rules: string[];
  explanation: string;
}

export interface FlagItem {
  id: string;
  submission_id: string;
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
    throw new Error(extractErrorMessage(data, `Request failed (${response.status})`));
  }
  return data as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const response = await fetch("/health");
  return (await response.json()) as HealthStatus;
}

export function registerUser(email: string, password: string): Promise<User> {
  return apiRequest<User>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function loginUser(email: string, password: string): Promise<TokenResponse> {
  return apiRequest<TokenResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function fetchMe(token: string): Promise<User> {
  return apiRequest<User>("/auth/me", { method: "GET" }, token);
}

export function analyzeContent(
  token: string,
  inputType: InputType,
  content: string,
): Promise<AnalysisResult> {
  return apiRequest<AnalysisResult>(
    "/analyze",
    {
      method: "POST",
      body: JSON.stringify({ input_type: inputType, content }),
    },
    token,
  );
}

export function createFlag(
  token: string,
  submissionId: string,
  reason: string,
): Promise<FlagItem> {
  return apiRequest<FlagItem>(
    "/flags",
    {
      method: "POST",
      body: JSON.stringify({ submission_id: submissionId, reason }),
    },
    token,
  );
}

export function listFlags(token: string): Promise<FlagItem[]> {
  return apiRequest<FlagItem[]>("/flags", { method: "GET" }, token);
}

export function moderateFlag(
  token: string,
  flagId: string,
  status: "verified" | "dismissed",
): Promise<FlagItem> {
  return apiRequest<FlagItem>(
    `/flags/${flagId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    },
    token,
  );
}

export interface SubmissionHistoryItem {
  submission_id: string;
  input_type: InputType;
  content_hash: string;
  extracted_preview: string;
  risk_score: number;
  verdict: Verdict;
  matched_rules: string[];
  explanation: string;
  created_at: string;
}

export function listSubmissions(token: string, limit = 20): Promise<SubmissionHistoryItem[]> {
  return apiRequest<SubmissionHistoryItem[]>(
    `/submissions?limit=${limit}`,
    { method: "GET" },
    token,
  );
}
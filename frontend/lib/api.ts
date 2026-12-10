export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

export interface HealthResponse {
  status: string;
  database: string;
  database_connected: boolean;
  indexed_chunks: number;
}

export interface ChunkOut {
  company: string;
  file: string;
  page: number;
  text: string;
  score: number;
}

export interface AskRequest {
  question: string;
  company?: string | null;
}

export interface AskResponse {
  id: number | null;
  answer: string;
  chunks: ChunkOut[];
  latency_ms: number;
}

export interface CompareRequest {
  question: string;
  companies: string[];
}

export interface CompareItem {
  company: string;
  answer: string;
  chunks: ChunkOut[];
}

export interface CompareResponse {
  question: string;
  results: CompareItem[];
  latency_ms: number;
}

export interface PolicyOut {
  id: number;
  company: string;
  display_name: string;
  policy_name: string;
  file_name: string;
  source: string;
  chunk_count: number;
  created_at: string;
}

export interface CompanyOption {
  company: string;
  display_name: string;
  policy_count: number;
}

export interface PoliciesResponse {
  policies: PolicyOut[];
  companies: CompanyOption[];
}

export interface UploadResponse {
  policy: PolicyOut;
  message: string;
}

export interface HistoryItem {
  id: number;
  mode: string;
  question: string;
  company_filter: string | null;
  answer_text: string;
  chunks_json: ChunkOut[];
  latency_ms: number;
  created_at: string;
}

export interface DeleteResponse {
  deleted: boolean;
  id: number;
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new ApiError(
      0,
      `Could not reach the backend API at ${API_BASE_URL}. Make sure FastAPI is running.`
    );
  }

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const data = (await response.json()) as { detail?: string };
      if (data?.detail) {
        detail = data.detail;
      }
    } catch {
      // Fall back to generic status message when body is not JSON.
    }
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/api/health");
}

export function getPolicies(): Promise<PoliciesResponse> {
  return request<PoliciesResponse>("/api/policies");
}

export function askQuestion(payload: AskRequest): Promise<AskResponse> {
  return request<AskResponse>("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function comparePolicies(payload: CompareRequest): Promise<CompareResponse> {
  return request<CompareResponse>("/api/compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function uploadPolicy(file: File, companyName: string): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("company_name", companyName);

  return request<UploadResponse>("/api/upload", {
    method: "POST",
    body: formData,
  });
}

export function deletePolicy(docId: number): Promise<DeleteResponse> {
  return request<DeleteResponse>(`/api/policies/${docId}`, {
    method: "DELETE",
  });
}

export function getHistory(limit = 30): Promise<HistoryItem[]> {
  return request<HistoryItem[]>(`/api/history?limit=${encodeURIComponent(limit)}`);
}

export function deleteHistoryItem(itemId: number): Promise<DeleteResponse> {
  return request<DeleteResponse>(`/api/history/${itemId}`, {
    method: "DELETE",
  });
}

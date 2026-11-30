const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export interface HealthStatus {
  status: string;
  service?: string;
  timestamp?: string;
  checks?: Record<string, string>;
}

export async function getApiHealth(): Promise<HealthStatus | null> {
  try {
    const res = await fetch(`${API_URL}/api/v1/health`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as HealthStatus;
  } catch {
    return null;
  }
}

export async function getApiReadiness(): Promise<HealthStatus | null> {
  try {
    const res = await fetch(`${API_URL}/api/v1/health/ready`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as HealthStatus;
  } catch {
    return null;
  }
}

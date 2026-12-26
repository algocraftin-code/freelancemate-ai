const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export function getStoredToken(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("fm_token") || "";
}

export function getStoredUser(): { id?: number; name: string; email: string; role?: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("fm_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, user: any) {
  if (typeof window === "undefined") return;
  localStorage.setItem("fm_token", token);
  localStorage.setItem("fm_user", JSON.stringify(user));
  window.dispatchEvent(new Event("fm-auth-change"));
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("fm_token");
  localStorage.removeItem("fm_user");
  window.dispatchEvent(new Event("fm-auth-change"));
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((init?.headers as Record<string, string>) || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `API Error (${res.status})`);
  }
  return data as T;
}

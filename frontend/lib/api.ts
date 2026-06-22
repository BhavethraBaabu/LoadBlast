/**
 * Small fetch wrapper for the LoadBlast backend.
 *
 * NEXT_PUBLIC_API_URL must point at the deployed backend (Render) in
 * production, e.g. https://loadblast-backend.onrender.com
 * Falls back to localhost:8000 for local dev.
 */

import type { CreateTestResponse, TestConfig, TestSummary } from "@/types/loadtest";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export function wsUrlForTest(testId: string): string {
  const wsBase = API_BASE_URL.replace(/^http/, "ws");
  return `${wsBase}/ws/tests/${testId}`;
}

export async function checkHealth(): Promise<{ status: string; service: string }> {
  const res = await fetch(`${API_BASE_URL}/health`);
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}

export async function createTest(config: TestConfig): Promise<CreateTestResponse> {
  const res = await fetch(`${API_BASE_URL}/tests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail ? JSON.stringify(body.detail) : `Request failed: ${res.status}`);
  }
  return res.json();
}

export async function stopTest(testId: string): Promise<{ test_id: string; state: string }> {
  const res = await fetch(`${API_BASE_URL}/tests/${testId}/stop`, { method: "POST" });
  if (!res.ok) throw new Error(`Stop request failed: ${res.status}`);
  return res.json();
}

export async function getTest(testId: string): Promise<TestSummary> {
  const res = await fetch(`${API_BASE_URL}/tests/${testId}`);
  if (!res.ok) throw new Error(`Get test failed: ${res.status}`);
  return res.json();
}

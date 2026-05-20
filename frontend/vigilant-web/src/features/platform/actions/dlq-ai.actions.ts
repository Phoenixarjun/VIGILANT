'use server';

import { cookies } from 'next/headers';

export interface DlqAiAnalysis {
  event_id: string;
  root_cause: string;
  recommendation: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  explanation: string[];
}

export interface DlqAiAnalysisError {
  error: string;
  detail: string;
  event_id: string;
}

export async function analyzeDlqEvent(
  eventId: string,
  rawPayload: string,
  errorReason: string,
  opsId: string
): Promise<DlqAiAnalysis | DlqAiAnalysisError> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 35000);

  let token: string | undefined;
  try {
    const cookieStore = await cookies();
    token = cookieStore.get('auth_token')?.value;
  } catch (error) {
    console.error('Error fetching auth_token in analyzeDlqEvent Server Action:', error);
  }

  try {
    const response = await fetch(`http://localhost:8081/api/v1/ai/ops/analyze-dlq`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Role': 'OPS',
        'X-User-Id': opsId,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        event_id: eventId,
        raw_payload: rawPayload,
        error_reason: errorReason,
      }),
      signal: controller.signal,
      cache: 'no-store',
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errPayload = await response.json().catch(() => ({}));
      return {
        error: 'AnalysisError',
        detail: errPayload.detail || `AI service returned status ${response.status}`,
        event_id: eventId,
      };
    }

    const data = await response.json();
    return data as DlqAiAnalysis;
  } catch (error: any) {
    clearTimeout(timeoutId);

    if (error.name === 'AbortError') {
      return {
        error: 'TimeoutError',
        detail: 'The DLQ AI analysis exceeded the execution window. Please try again.',
        event_id: eventId,
      };
    }

    return {
      error: 'ConnectionError',
      detail: error.message || 'Could not establish connection to the AI service.',
      event_id: eventId,
    };
  }
}

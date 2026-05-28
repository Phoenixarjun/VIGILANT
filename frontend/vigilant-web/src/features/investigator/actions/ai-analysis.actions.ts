'use server';

import { cookies } from 'next/headers';

export interface AiVerdict {
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  reasoning: string[];
  action: 'ALLOW' | 'REVIEW' | 'BLOCK';
}

export interface AiAnalysisError {
  error: string;
  detail: string;
  transaction_id: string;
}

/**
 * Server Action to trigger the Fraud AI Agent state machine.
 * Communicates with the core AI Service via the VIGILANT API Gateway.
 */
export async function triggerAiAnalysis(
  transactionId: string,
  investigatorId: string
): Promise<AiVerdict | AiAnalysisError> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 40000); // 40 seconds timeout guard

  let token: string | undefined;
  try {
    const cookieStore = await cookies();
    token = cookieStore.get('auth_token')?.value;
  } catch (error) {
    console.error('Error fetching auth_token in triggerAiAnalysis Server Action:', error);
  }

  try {
    const response = await fetch(`http://localhost:8081/api/v1/ai/analyze/${transactionId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Role': 'INVESTIGATOR',
        'X-User-Id': investigatorId,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
      signal: controller.signal,
      cache: 'no-store', // Ensure we bypass intermediate caches
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errPayload = await response.json().catch(() => ({}));
      return {
        error: 'AnalysisError',
        detail: errPayload.detail || `AI Gateway service returned status ${response.status}`,
        transaction_id: transactionId,
      };
    }

    const data = await response.json();
    return data as AiVerdict;
  } catch (error: any) {
    clearTimeout(timeoutId);

    if (error.name === 'AbortError') {
      return {
        error: 'TimeoutError',
        detail: 'The AI Analysis state machine exceeded the 40-second execution window. Please try again.',
        transaction_id: transactionId,
      };
    }

    return {
      error: 'ConnectionError',
      detail: error.message || 'Could not establish connection to the VIGILANT API Gateway.',
      transaction_id: transactionId,
    };
  }
}

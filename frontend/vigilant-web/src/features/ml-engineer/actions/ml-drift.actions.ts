'use server';

import { cookies } from 'next/headers';

export interface DriftExplanation {
  explanation: string;
  recommendation: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface DriftExplanationError {
  error: string;
  detail: string;
}

/**
 * Server Action to invoke the Drift Translator AI Engine.
 * Translates complex ML statistical metrics into human-readable action summaries.
 */
export async function explainMlDrift(
  psiScore: number,
  ksScore: number,
  driftingFeatures: string[],
  modelName: string,
  mleId: string
): Promise<DriftExplanation | DriftExplanationError> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 seconds timeout guard

  let token: string | undefined;
  try {
    const cookieStore = await cookies();
    token = cookieStore.get('auth_token')?.value;
  } catch (error) {
    console.error('Error fetching auth_token in explainMlDrift Server Action:', error);
  }

  try {
    const response = await fetch(`http://localhost:8081/api/v1/ai/mle/explain-drift`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Role': 'MLE',
        'X-User-Id': mleId,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        psi_score: psiScore,
        ks_score: ksScore,
        drifting_features: driftingFeatures,
        model_name: modelName,
      }),
      signal: controller.signal,
      cache: 'no-store',
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errPayload = await response.json().catch(() => ({}));
      return {
        error: 'ExplanationError',
        detail: errPayload.detail || `AI Gateway service returned status ${response.status}`,
      };
    }

    const data = await response.json();
    return data as DriftExplanation;
  } catch (error: any) {
    clearTimeout(timeoutId);

    if (error.name === 'AbortError') {
      return {
        error: 'TimeoutError',
        detail: 'The AI Drift Translator exceeded the execution window. Please try again.',
      };
    }

    return {
      error: 'ConnectionError',
      detail: error.message || 'Could not establish connection to the VIGILANT API Gateway.',
    };
  }
}

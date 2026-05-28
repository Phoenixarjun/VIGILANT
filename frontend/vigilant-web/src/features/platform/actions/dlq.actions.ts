'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';

export interface DlqEvent {
  id: string;
  raw_payload: string;
  error_reason: string;
  created_at: string;
  status: string;
}

const OPS_API_URL = process.env.NEXT_PUBLIC_API_GATEWAY_URL;

async function getAuthHeaders(): Promise<HeadersInit> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('auth_token')?.value;
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  } catch (error) {
    console.error('Error fetching auth_token cookies in Server Action:', error);
  }
  return headers;
}

export async function fetchPendingDlq(): Promise<DlqEvent[]> {
  const url = `${OPS_API_URL}/ops/dlq`;
  console.log(`Server Action: Fetching DLQ from ${url}`);
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(url, {
      headers,
      cache: 'no-store',
    });

    if (!response.ok) {
      console.error(`Ops API returned ${response.status}: ${await response.text()}`);
      return [];
    }

    const data = await response.json();
    console.log(`Server Action: Fetched ${data.length} events`);
    return data;
  } catch (error) {
    // Handle ECONNREFUSED or other network errors gracefully
    console.error('Failed to fetch DLQ events from Orchestrator:', error);
    return [];
  }
}

export async function replayDlqEvent(id: string): Promise<{ success: boolean; message?: string }> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${OPS_API_URL}/ops/dlq/replay/${id}`, {
      method: 'POST',
      headers,
      cache: 'no-store',
    });

    if (response.ok) {
      revalidatePath('/platform/dlq');
      return { success: true };
    }

    const errorText = await response.text();
    return { 
      success: false, 
      message: errorText || `Failed to replay event (${response.status})` 
    };
  } catch (error) {
    console.error('Replay action failed:', error);
    return { success: false, message: 'Network error during replay attempt' };
  }
}


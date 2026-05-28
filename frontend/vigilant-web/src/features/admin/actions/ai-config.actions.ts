'use server';

import { api } from "@/lib/api";
import { revalidatePath } from "next/cache";

export interface AIProvider {
  id: number;
  provider_name: string;
  model_name: string;
  is_active: boolean;
}

/**
 * Fetches configured LLM API providers from the backend via the API Gateway.
 * Raw API keys are never returned for security.
 */
export async function fetchAiProviders(): Promise<AIProvider[]> {
  try {
    const res = await api.get<AIProvider[]>('/api/v1/admin/ai-providers', {
      headers: {
        'X-Role': 'ADMIN',
      },
    });
    return res.data;
  } catch (error) {
    console.error('Error fetching AI providers:', error);
    throw error;
  }
}

/**
 * Persists a new LLM provider config.
 * Encrypts the API key at rest on the backend.
 */
export async function saveAiProvider(name: string, modelName: string, apiKey: string): Promise<AIProvider> {
  try {
    const res = await api.post<AIProvider>(
      '/api/v1/admin/ai-providers',
      { provider_name: name, model_name: modelName, api_key: apiKey },
      {
        headers: {
          'X-Role': 'ADMIN',
        },
      }
    );
    revalidatePath('/admin/ai-control');
    return res.data;
  } catch (error) {
    console.error('Error saving AI provider:', error);
    throw error;
  }
}

/**
 * Toggles a provider on or off.
 */
export async function toggleAiProvider(id: number, isActive: boolean): Promise<AIProvider> {
  try {
    const res = await api.patch<AIProvider>(
      `/api/v1/admin/ai-providers/${id}`,
      { is_active: isActive },
      {
        headers: {
          'X-Role': 'ADMIN',
        },
      }
    );
    revalidatePath('/admin/ai-control');
    return res.data;
  } catch (error) {
    console.error('Error toggling AI provider:', error);
    throw error;
  }
}

/**
 * Permanently deletes a provider config and its key from the database.
 */
export async function deleteAiProvider(id: number): Promise<void> {
  try {
    await api.delete(`/api/v1/admin/ai-providers/${id}`, {
      headers: {
        'X-Role': 'ADMIN',
      },
    });
    revalidatePath('/admin/ai-control');
  } catch (error) {
    console.error('Error deleting AI provider:', error);
    throw error;
  }
}

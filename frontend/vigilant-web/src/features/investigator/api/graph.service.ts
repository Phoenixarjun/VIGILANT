'use server';

import { cookies } from 'next/headers';

export interface GraphNode {
  id: string;
  label: string;
  group: string;
}

export interface GraphLink {
  source: string;
  target: string;
  label?: string;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

/**
 * Fetches the fraud ring graph for a specific user via the API Gateway as a secure Server Action.
 */
export const fetchUserGraph = async (userId: string): Promise<GraphData> => {
  let token: string | undefined;
  try {
    const cookieStore = await cookies();
    token = cookieStore.get('auth_token')?.value;
  } catch (error) {
    console.error('Error fetching auth_token in fetchUserGraph Server Action:', error);
  }

  try {
    const response = await fetch(`http://localhost:8081/api/v1/graph/user/${userId}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
      cache: 'no-store', // Ensure we bypass intermediate caching
    });

    if (!response.ok) {
      console.error(`Graph service returned status ${response.status}`);
      return { nodes: [], links: [] };
    }

    const data = await response.json();
    return data as GraphData;
  } catch (error) {
    console.error("Graph Service Error:", error);
    // Return empty graph to prevent UI crash
    return { nodes: [], links: [] };
  }
};

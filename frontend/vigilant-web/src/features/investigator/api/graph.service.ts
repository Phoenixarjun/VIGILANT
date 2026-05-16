import { api } from "@/lib/api";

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
 * Fetches the fraud ring graph for a specific user via the API Gateway.
 */
export const fetchUserGraph = async (userId: string): Promise<GraphData> => {
  try {
    const response = await api.get<GraphData>(`/api/v1/graph/user/${userId}`);
    return response.data;
  } catch (error) {
    console.error("Graph Service Error:", error);
    // Return empty graph to prevent UI crash
    return { nodes: [], links: [] };
  }
};

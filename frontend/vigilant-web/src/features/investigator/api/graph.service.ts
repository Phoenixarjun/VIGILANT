import axios from "axios";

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
 * Fetches the fraud ring graph for a specific user directly from the Go Graph Service.
 * Bypasses the Java API Gateway to resolve 500 errors during local development.
 */
export const fetchUserGraph = async (userId: string): Promise<GraphData> => {
  try {
    const response = await axios.get<GraphData>(`http://localhost:8085/api/v1/graph/user/${userId}`);
    return response.data;
  } catch (error) {
    console.error("Graph Service Error:", error);
    // Return empty graph to prevent UI crash
    return { nodes: [], links: [] };
  }
};

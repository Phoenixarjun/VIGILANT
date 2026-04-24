import { api } from "@/lib/api";
import type { SimulationRequest, SimulationResponse } from "../types";

export const simulationService = {
  runSimulation: async (data: SimulationRequest): Promise<SimulationResponse> => {
    const response = await api.post<SimulationResponse>("/api/v1/simulate", data);
    return response.data;
  },
};
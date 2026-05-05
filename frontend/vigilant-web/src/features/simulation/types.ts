export interface SimulationRequest {
  mode: "random" | "targeted";
  volume: number;
  profile: "ieee" | "cc" | "vigilant_ecommerce" | "mixed";
  target_user_id?: string;
}

export interface SimulationResponse {
  total_success: number;
  total_blocked: number;
  p95_latency: string;
  p99_latency: string;
  total_volume: number;
}
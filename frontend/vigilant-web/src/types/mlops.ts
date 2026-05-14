export interface FeedbackStats {
  [label: string]: number;
}

export interface ModelPerformance {
  name: string;
  pr_auc: number;
  deployed_at: string;
}

export interface ActiveModel {
  id: string;
  name: string;
  pr_auc: number | null;
  deployed_at: string | null;
  is_champion: boolean;
}

export interface ActiveModelsResponse {
  active_models: ActiveModel[];
  discovery_timestamp: string;
}

export interface DriftStatusResponse {
  psi_score: number;
  status: 'STABLE' | 'WARNING' | 'CRITICAL';
  last_checked: string;
  feature_store_latency_ms: number;
}

export interface PipelineStats {
  next_run: string;
  last_run_status: string;
  dag_id: string;
  labels_processed_today: number;
}

export interface DriftHistory {
  timestamp: string;
  psi_score: number;
  ks_score: number;
  status: 'STABLE' | 'WARNING' | 'CRITICAL';
}

export interface TrainingData {
  id: string;
  transaction_id: string;
  human_label: string;
  investigator_id: string;
  created_at: string;
}

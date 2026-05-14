import { api } from '@/lib/api';
import { FeedbackStats, ActiveModelsResponse, DriftStatusResponse, TrainingData, DriftHistory, PipelineStats } from '@/types/mlops';

export const mlopsService = {
  getFeedbackStats: async (): Promise<FeedbackStats> => {
    const response = await api.get<FeedbackStats>('/api/v1/mlops/feedback/stats');
    return response.data;
  },

  getActiveModels: async (): Promise<ActiveModelsResponse> => {
    const response = await api.get<ActiveModelsResponse>('/api/v1/mlops/models/active');
    return response.data;
  },

  getDriftStatus: async (): Promise<DriftStatusResponse> => {
    const response = await api.get<DriftStatusResponse>('/api/v1/mlops/drift/status');
    return response.data;
  },

  getDriftHistory: async (): Promise<DriftHistory[]> => {
    const response = await api.get<DriftHistory[]>('/api/v1/mlops/drift/history');
    return response.data;
  },

  getPipelineStats: async (): Promise<PipelineStats> => {
    const response = await api.get<PipelineStats>('/api/v1/mlops/pipeline/stats');
    return response.data;
  },

  getFeedbackHistory: async (): Promise<TrainingData[]> => {
    const response = await api.get<TrainingData[]>('/api/v1/mlops/feedback/history');
    return response.data;
  },

  promoteModel: async (tenant: string, newChampionName: string): Promise<{ message: string }> => {
    const response = await api.post<{ message: string }>('/api/v1/mlops/models/promote', {
      tenant,
      new_champion_name: newChampionName
    });
    return response.data;
  },
};

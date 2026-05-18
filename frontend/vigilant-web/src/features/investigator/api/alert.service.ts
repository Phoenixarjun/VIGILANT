import { api } from '@/lib/api';
import { Client, IMessage } from '@stomp/stompjs';
import { useEffect, useRef } from 'react';

// Types
export type AlertStatus = 'OPEN' | 'LOCKED' | 'RESOLVED_SAFE' | 'RESOLVED_FRAUD';

export interface Alert {
  id: string;
  transactionId: string;
  tenantId: string;
  riskScore: number;
  status: AlertStatus;
  assignedInvestigatorId: string | null;
  rawContext: string;
  createdAt: string;
  updatedAt: string;
}

// REST API
export const alertService = {
  async getPendingAlerts(tenantId: string): Promise<Alert[]> {
    const res = await api.get<Alert[]>(`/api/v1/alerts/${tenantId}/pending`);
    return res.data;
  },

  async lockAlert(alertId: string, investigatorId: string): Promise<Alert> {
    const res = await api.post<Alert>(`/api/v1/alerts/${alertId}/lock`, null, {
      headers: {
        'X-Investigator-Id': investigatorId,
      },
    });
    return res.data;
  },

  async resolveAlert(alertId: string, investigatorId: string, status: AlertStatus): Promise<Alert> {
    const res = await api.post<Alert>(`/api/v1/alerts/${alertId}/resolve`, {
      investigatorId,
      resolution: status,
    }, {
      headers: {
        'X-Investigator-Id': investigatorId,
      },
    });
    return res.data;
  }
};

// WebSocket Hook
export function useAlertWebSocket(tenantId: string, onMessageCallback: (alert: Alert) => void) {
  const clientRef = useRef<Client | null>(null);

  useEffect(() => {
    const client = new Client({
      brokerURL: 'ws://localhost:8084/ws-alerts/websocket', // direct bypass for local dev (websocket native transport for STOMP)
      reconnectDelay: 5000,
      onConnect: () => {
        console.log('Connected to Alert STOMP WebSocket');
        client.subscribe(`/topic/alerts/${tenantId}`, (message: IMessage) => {
          if (message.body) {
            const newAlert: Alert = JSON.parse(message.body);
            onMessageCallback(newAlert);
          }
        });
      },
      onStompError: (frame) => {
        console.error('STOMP Error:', frame.headers['message']);
      },
    });

    client.activate();
    clientRef.current = client;

    return () => {
      client.deactivate();
    };
  }, [tenantId, onMessageCallback]);
}

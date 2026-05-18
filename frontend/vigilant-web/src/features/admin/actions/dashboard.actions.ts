'use server';

import { userService } from "@/features/users/api/user.service";
import Redis from 'ioredis';

export interface GlobalDashboardStats {
  totalUsers: number;
  investigatorCount: number;
  mleCount: number;
  opsCount: number;
  activeTenants: number;
  isChaosSimulationRunning: boolean;
  systemStatus: 'healthy' | 'warning' | 'critical';
}

const REDIS_URL = process.env.METRICS_REDIS_URL || 'redis://localhost:6379/0';

export async function fetchGlobalStats(): Promise<GlobalDashboardStats> {
  // 1. Fetch all users
  const users = await userService.getUsers();

  // 2. Calculate aggregates
  const totalUsers = users.length;
  const investigatorCount = users.filter(u => u.role === 'INVESTIGATOR').length;
  const mleCount = users.filter(u => u.role === 'MLE').length;
  const opsCount = users.filter(u => u.role === 'OPS').length;

  // 3. Unique active tenants
  const uniqueTenants = new Set(
    users
      .map(u => u.tenant_scope)
      .filter(t => t !== 'global')
  );
  const activeTenants = uniqueTenants.size;

  // 4. Check Chaos Simulation status in Redis
  let isChaosSimulationRunning = false;
  const redis = new Redis(REDIS_URL, {
    maxRetriesPerRequest: 1,
    connectTimeout: 1000,
  });

  try {
    const activeFlag = await redis.get('chaos:simulation:active');
    isChaosSimulationRunning = activeFlag === 'true';
  } catch (error) {
    console.error('Failed to check chaos status in Redis:', error);
  } finally {
    await redis.quit();
  }

  // 5. Determine system status based on some simple logic (e.g. users exist, redis up)
  // In a real app, this would check heartbeat signals of all microservices
  const systemStatus = totalUsers > 0 ? 'healthy' : 'warning';

  return {
    totalUsers,
    investigatorCount,
    mleCount,
    opsCount,
    activeTenants,
    isChaosSimulationRunning,
    systemStatus
  };
}

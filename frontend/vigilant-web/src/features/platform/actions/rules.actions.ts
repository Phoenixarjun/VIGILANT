'use server';

import { Pool } from 'pg';
import Redis from 'ioredis';
import { revalidatePath } from 'next/cache';

export interface Rule {
  id: string;
  tenant_id: string;
  name: string;
  category: string;
  condition_json: string;
  score_modifier: number;
  action: number;
  is_active: boolean;
  description?: string;
}

// Ensure the db connection does not drop or recreate constantly in dev by attaching it to global in a real app.
// For server actions, a simple module-scoped pool works unless HMR kicks in heavily.
const pool = new Pool({
  connectionString: process.env.RULES_DB_URL || 'postgres://rules_admin:rules_password@localhost:5435/rules_db',
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

export async function fetchActiveRules(): Promise<Rule[]> {
  const client = await pool.connect();
  try {
    const res = await client.query('SELECT * FROM rules ORDER BY tenant_id, category, id');
    return res.rows as Rule[];
  } catch (error) {
    console.error('Failed to fetch rules:', error);
    return [];
  } finally {
    client.release();
  }
}

export async function triggerRulesHotReload(): Promise<boolean> {
  let redis: Redis | null = null;
  try {
    redis = new Redis(process.env.RULES_REDIS_URL || 'redis://localhost:6382');
    const count = await redis.publish('rules.updated', 'reload');
    console.log(`Published reload message. Listeners: ${count}`);
    revalidatePath('/platform/rules');
    return true;
  } catch (error) {
    console.error('Failed to trigger hot reload:', error);
    return false;
  } finally {
    if (redis) {
      // Close the connection immediately after publishing
      redis.quit();
    }
  }
}
export async function createRule(data: Partial<Rule>): Promise<boolean> {
  const client = await pool.connect();
  try {
    const id = data.id || `RULE-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
    const { tenant_id, name, category, condition_json, score_modifier, action, is_active, description } = data;
    
    await client.query(
      `INSERT INTO rules (id, tenant_id, name, category, condition_json, score_modifier, action, is_active, description) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [id, tenant_id, name, category, condition_json, score_modifier, action, is_active ?? true, description]
    );
    
    revalidatePath('/platform/rules');
    return true;
  } catch (error) {
    console.error('Failed to create rule:', error);
    return false;
  } finally {
    client.release();
  }
}

export async function updateRule(id: string, data: Partial<Rule>): Promise<boolean> {
  const client = await pool.connect();
  try {
    const { tenant_id, name, category, condition_json, score_modifier, action, is_active, description } = data;
    
    await client.query(
      `UPDATE rules SET tenant_id = $1, name = $2, category = $3, condition_json = $4, score_modifier = $5, action = $6, is_active = $7, description = $8 
       WHERE id = $9`,
      [tenant_id, name, category, condition_json, score_modifier, action, is_active, description, id]
    );
    
    revalidatePath('/platform/rules');
    return true;
  } catch (error) {
    console.error('Failed to update rule:', error);
    return false;
  } finally {
    client.release();
  }
}

export async function deleteRule(id: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('DELETE FROM rules WHERE id = $1', [id]);
    revalidatePath('/platform/rules');
    return true;
  } catch (error) {
    console.error('Failed to delete rule:', error);
    return false;
  } finally {
    client.release();
  }
}

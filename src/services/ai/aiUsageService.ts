import { openDB } from 'idb';
import { AIUsageRecord } from './types';
import { createId } from '../../utils/format';

const USAGE_KEY = 'ai_usage_logs_v1';

async function getSettingsStore() {
  return openDB('fileverse-local-db');
}

export async function recordAIUsage(
  entry: Omit<AIUsageRecord, 'id' | 'timestamp'>
): Promise<AIUsageRecord> {
  const full: AIUsageRecord = {
    ...entry,
    id: createId('aiu'),
    timestamp: Date.now(),
  };

  try {
    const db = await getSettingsStore();
    const existing = ((await db.get('settings', USAGE_KEY)) as AIUsageRecord[] | undefined) || [];
    const next = [full, ...existing].slice(0, 300);
    await db.put('settings', next, USAGE_KEY);
  } catch {
    // Non-fatal in non-browser/test environments
  }

  return full;
}

export async function listAIUsage(): Promise<AIUsageRecord[]> {
  try {
    const db = await getSettingsStore();
    const existing = ((await db.get('settings', USAGE_KEY)) as AIUsageRecord[] | undefined) || [];
    return existing;
  } catch {
    return [];
  }
}

export async function clearAIUsage(): Promise<void> {
  try {
    const db = await getSettingsStore();
    await db.put('settings', [], USAGE_KEY);
  } catch {
    // ignore
  }
}

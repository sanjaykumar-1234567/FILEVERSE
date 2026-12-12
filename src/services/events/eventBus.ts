import { openDB } from 'idb';
import { createId } from '../../utils/format';

export type SystemEventStatus = 'success' | 'failed' | 'pending' | 'info';

export interface SystemEvent {
  id: string;
  eventType: string;
  timestamp: number;
  sourceModule: string;
  fileId?: string;
  metadata?: Record<string, unknown>;
  status: SystemEventStatus;
}

type EventListener = (event: SystemEvent) => void;
const listeners = new Set<EventListener>();

export function subscribeSystemEvents(listener: EventListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function emitSystemEvent(
  eventType: string,
  sourceModule: string,
  options?: {
    fileId?: string;
    metadata?: Record<string, unknown>;
    status?: SystemEventStatus;
  }
): Promise<SystemEvent> {
  const evt: SystemEvent = {
    id: createId('evt'),
    eventType,
    timestamp: Date.now(),
    sourceModule,
    fileId: options?.fileId,
    metadata: options?.metadata,
    status: options?.status ?? 'success',
  };

  listeners.forEach((fn) => {
    try {
      fn(evt);
    } catch {
      // Isolate listener errors
    }
  });

  try {
    const db = await openDB('fileverse-local-db', 4);
    if (db.objectStoreNames.contains('system_events')) {
      await db.put('system_events', evt);
    }
  } catch {
    // Non-fatal in non-browser unit test contexts
  }

  return evt;
}

export async function listSystemEvents(limit = 150): Promise<SystemEvent[]> {
  try {
    const db = await openDB('fileverse-local-db', 4);
    if (!db.objectStoreNames.contains('system_events')) return [];
    const all = (await db.getAll('system_events')) as SystemEvent[];
    return all.sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
  } catch {
    return [];
  }
}

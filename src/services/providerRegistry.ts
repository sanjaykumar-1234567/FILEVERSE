import {
  FUTURE_CLOUD_PROVIDERS,
  ProviderDescriptor,
} from '../adapters/cloud-interfaces/providers';

export const ACTIVE_LOCAL_PROVIDERS: ProviderDescriptor[] = [
  {
    domain: 'storage',
    id: 'local-indexeddb',
    name: 'LocalIndexedDBProvider',
    status: 'active-local',
    description: 'Active browser IndexedDB metadata + binary blob storage engine.',
  },
  {
    domain: 'backup',
    id: 'local-backup',
    name: 'LocalBackupProvider',
    status: 'active-local',
    description: 'Active SHA-256 verified JSON/blob backup archive & restore engine.',
  },
  {
    domain: 'queue',
    id: 'local-job-queue',
    name: 'LocalJobQueueProvider',
    status: 'active-local',
    description: 'Active controlled-concurrency async job queue with retries & cancellation.',
  },
  {
    domain: 'events',
    id: 'local-event-bus',
    name: 'LocalEventBus',
    status: 'active-local',
    description: 'Active structured in-browser pub/sub event bus persisted to IndexedDB.',
  },
  {
    domain: 'metrics',
    id: 'local-metrics',
    name: 'LocalMetricsProvider',
    status: 'active-local',
    description: 'Active real-time browser telemetry, latency, and quota metrics collector.',
  },
  {
    domain: 'sync',
    id: 'local-sync',
    name: 'LocalSyncProvider',
    status: 'active-local',
    description: 'Active local two-workspace manifest & SHA-256 conflict resolution engine.',
  },
  {
    domain: 'auth',
    id: 'local-demo-identity',
    name: 'LocalDemoIdentityProvider',
    status: 'active-local',
    description: 'Active local single-user browser session identity (no remote auth).',
  },
];

export function getAllProviderDescriptors(): ProviderDescriptor[] {
  return [...ACTIVE_LOCAL_PROVIDERS, ...FUTURE_CLOUD_PROVIDERS];
}

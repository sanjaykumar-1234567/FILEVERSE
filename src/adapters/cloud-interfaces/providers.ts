/**
 * Provider-Independent Cloud-Ready Architecture Interfaces
 *
 * All FILEVERSE modules program against these interfaces rather than coupling
 * directly to AWS SDKs, Azure SDKs, or browser-specific APIs.
 * Currently ONLY Local* providers are active. Future cloud providers require
 * a secure backend proxy and explicit user configuration.
 */

export type ProviderAvailability = 'active-local' | 'future-not-configured';

export interface ProviderDescriptor {
  domain: 'storage' | 'backup' | 'queue' | 'events' | 'metrics' | 'sync' | 'auth';
  id: string;
  name: string;
  status: ProviderAvailability;
  description: string;
  futureTarget?: string;
}

export interface StorageProvider {
  readonly descriptor: ProviderDescriptor;
  listContainers(): Promise<string[]>;
  getObjectBlob(key: string): Promise<Blob | undefined>;
  putObjectBlob(key: string, blob: Blob): Promise<void>;
  deleteObjectBlob(key: string): Promise<void>;
}

export interface BackupProvider {
  readonly descriptor: ProviderDescriptor;
  exportBackupPayload(manifestJson: string): Promise<Blob>;
}

export interface JobQueueProvider {
  readonly descriptor: ProviderDescriptor;
  enqueue(jobType: string, payload: Record<string, unknown>): Promise<string>;
}

export interface EventProvider {
  readonly descriptor: ProviderDescriptor;
  publish(eventType: string, sourceModule: string, metadata?: Record<string, unknown>): Promise<void>;
}

export interface MetricsProvider {
  readonly descriptor: ProviderDescriptor;
  recordMetric(name: string, value: number, unit: string, module: string): Promise<void>;
}

export interface SyncProvider {
  readonly descriptor: ProviderDescriptor;
  compareManifests(sourceId: string, targetId: string): Promise<{ pendingCount: number }>;
}

export interface AuthenticationProvider {
  readonly descriptor: ProviderDescriptor;
  getCurrentPrincipal(): { id: string; displayName: string; mode: 'local-demo' | 'authenticated' };
}

/**
 * Documented Future Cloud Placeholders (Never pretend to perform live cloud operations).
 */
export const FUTURE_CLOUD_PROVIDERS: ProviderDescriptor[] = [
  {
    domain: 'storage',
    id: 'aws-s3',
    name: 'S3Provider (Future)',
    status: 'future-not-configured',
    description: 'Object storage adapter for Amazon S3 via presigned backend URLs.',
    futureTarget: 'AWS S3',
  },
  {
    domain: 'storage',
    id: 'azure-blob',
    name: 'AzureBlobProvider (Future)',
    status: 'future-not-configured',
    description: 'Container & blob storage adapter for Azure Blob Storage.',
    futureTarget: 'Azure Blob Storage',
  },
  {
    domain: 'storage',
    id: 'gcs',
    name: 'GoogleCloudStorageProvider (Future)',
    status: 'future-not-configured',
    description: 'Bucket storage adapter for Google Cloud Storage.',
    futureTarget: 'Google Cloud Storage',
  },
  {
    domain: 'backup',
    id: 'cloud-backup',
    name: 'CloudBackupProvider (Future)',
    status: 'future-not-configured',
    description: 'Cross-region encrypted backup vault synchronization.',
    futureTarget: 'AWS S3 Glacier / AWS Backup',
  },
  {
    domain: 'queue',
    id: 'aws-sqs',
    name: 'SQSProvider (Future)',
    status: 'future-not-configured',
    description: 'Distributed asynchronous job queue adapter.',
    futureTarget: 'AWS SQS + Lambda',
  },
  {
    domain: 'events',
    id: 'aws-eventbridge',
    name: 'EventBridgeProvider (Future)',
    status: 'future-not-configured',
    description: 'Serverless event bus & Step Functions orchestration adapter.',
    futureTarget: 'AWS EventBridge / Step Functions',
  },
  {
    domain: 'metrics',
    id: 'aws-cloudwatch',
    name: 'CloudWatchProvider (Future)',
    status: 'future-not-configured',
    description: 'Telemetry & structured log aggregation adapter.',
    futureTarget: 'AWS CloudWatch',
  },
  {
    domain: 'sync',
    id: 'remote-sync',
    name: 'RemoteSyncProvider (Future)',
    status: 'future-not-configured',
    description: 'Multi-device delta & manifest synchronization via DynamoDB + S3.',
    futureTarget: 'AWS DynamoDB + S3',
  },
  {
    domain: 'auth',
    id: 'aws-cognito',
    name: 'CognitoProvider (Future)',
    status: 'future-not-configured',
    description: 'Federated authentication, RBAC, and KMS key scoping.',
    futureTarget: 'AWS Cognito / IAM',
  },
];

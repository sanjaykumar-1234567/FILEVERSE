import React from 'react';
import { ArrowUpRight, CheckCircle2, Cloud, Layers } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { getAllProviderDescriptors } from '../../services/providerRegistry';
import { NavModule } from '../../types/fileverse';

const MODULE_CATALOG: Array<{
  id: NavModule;
  name: string;
  group: string;
  description: string;
  dependencies: string[];
  cloudReadyTarget: string;
}> = [
  { id: 'overview', name: 'Overview Dashboard', group: 'Core Platform', description: 'Library KPIs, Recharts analytics, Insight Engine & simulations.', dependencies: ['StorageAdapter', 'AnalyticsService'], cloudReadyTarget: 'Local + Hybrid' },
  { id: 'documind', name: 'DocuMind AI', group: 'Core Platform', description: 'Full-document PDF/text extraction, LexRank summarization & Q&A.', dependencies: ['pdfjs-dist', 'AIProviderService'], cloudReadyTarget: 'Gemini / OpenRouter / Local' },
  { id: 'aicontrol', name: 'AI Control Center', group: 'Core Platform', description: 'Multi-provider LLM hub (Gemini, OpenRouter, Claude, OpenAI, Custom).', dependencies: ['AIProviderService'], cloudReadyTarget: 'BYO API Key (Opt-In)' },
  { id: 'cloudvault', name: 'CloudVault', group: 'Storage & Reliability', description: 'Universal container & object storage manager.', dependencies: ['StorageProvider'], cloudReadyTarget: 'AWS S3 / Azure Blob / GCS' },
  { id: 'backup', name: 'Backup Center', group: 'Storage & Reliability', description: 'Full-content backups, SHA-256 verification & recovery simulation.', dependencies: ['BackupProvider', 'WebCrypto'], cloudReadyTarget: 'AWS S3 / AWS Backup' },
  { id: 'storage-optimizer', name: 'Storage Optimizer', group: 'Storage & Reliability', description: 'Efficiency score, compression & retention simulations.', dependencies: ['DeduplicationService'], cloudReadyTarget: 'S3 Intelligent-Tiering' },
  { id: 'deduplication', name: 'Deduplication Engine', group: 'Storage & Reliability', description: 'Content-addressable shared blobs with ref counting.', dependencies: ['IndexedDB v4', 'SHA-256'], cloudReadyTarget: 'Content-Addressable S3' },
  { id: 'syncengine', name: 'SyncEngine', group: 'Storage & Reliability', description: 'Two-workspace local manifest diff & conflict resolution.', dependencies: ['SyncProvider'], cloudReadyTarget: 'DynamoDB + S3 Sync' },
  { id: 'eventflow', name: 'EventFlow', group: 'Automation & Intelligence', description: 'Trigger → Condition → Action local workflow engine.', dependencies: ['LocalEventBus'], cloudReadyTarget: 'AWS EventBridge / Step Functions' },
  { id: 'pipeline', name: 'Processing Pipeline', group: 'Automation & Intelligence', description: 'Controlled-concurrency async job queue with retries.', dependencies: ['JobQueueProvider', 'WebWorkers'], cloudReadyTarget: 'AWS SQS + Lambda' },
  { id: 'knowledgegraph', name: 'KnowledgeGraph', group: 'Automation & Intelligence', description: 'Entity, keyword & topic relationship graph.', dependencies: ['GraphService'], cloudReadyTarget: 'Optional Embeddings API' },
  { id: 'securestore', name: 'SecureStore', group: 'Security & Operations', description: 'SHA-256 integrity checks, PII risk indicators & audit export.', dependencies: ['WebCrypto', 'EventBus'], cloudReadyTarget: 'Cognito / KMS / CloudTrail' },
  { id: 'cloudops', name: 'CloudOps', group: 'Security & Operations', description: 'Real browser health checks, quota, latency & error telemetry.', dependencies: ['MetricsProvider'], cloudReadyTarget: 'AWS CloudWatch' },
];

export const ModuleRegistryView: React.FC = () => {
  const { setActiveModule } = useFileverse();
  const providers = getAllProviderDescriptors();

  return (
    <div className="page-transition space-y-6">
      <div className="glass-card rounded-2xl p-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
          <Layers className="h-3.5 w-3.5" />
          Module Registry &amp; Cloud-Ready Provider Matrix
        </div>
        <h2 className="mt-2 text-xl font-extrabold text-white">Installed Modules, Health &amp; Provider Architecture</h2>
        <p className="mt-0.5 text-xs text-[#8E9BB8]">
          All modules run 100% locally today via active Local* providers. Cloud providers are documented interfaces only and never perform fake remote calls.
        </p>
      </div>

      {/* Module Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {MODULE_CATALOG.map((m) => (
          <div key={m.id} className="glass-card flex flex-col justify-between rounded-2xl p-4 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">{m.name}</span>
                <span className="inline-flex items-center gap-1 rounded bg-[#10B981]/20 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
                  <CheckCircle2 className="h-3 w-3" /> Active
                </span>
              </div>
              <div className="text-[10px] uppercase tracking-wider text-[#00E5FF]">{m.group}</div>
              <p className="text-xs text-[#CBD5E1]">{m.description}</p>
              <div className="text-[11px] text-[#8E9BB8]">Deps: {m.dependencies.join(', ')}</div>
              <div className="text-[11px] text-[#D6B66A]">Future Cloud Target: {m.cloudReadyTarget}</div>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule(m.id)}
              className="inline-flex items-center gap-1 self-start text-xs font-semibold text-[#00E5FF] hover:underline"
            >
              Open Module <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Provider Registry Table */}
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
          <Cloud className="h-4 w-4" /> Provider Registry ({providers.length} registered)
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {providers.map((p) => (
            <div key={p.id} className="rounded-xl border border-white/10 bg-[#070B18]/80 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{p.name}</span>
                <span
                  className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                    p.status === 'active-local'
                      ? 'bg-[#10B981]/20 text-[#10B981]'
                      : 'bg-white/10 text-[#8E9BB8]'
                  }`}
                >
                  {p.status === 'active-local' ? 'Active Local' : 'Not Configured'}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[#8E9BB8]">{p.description}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

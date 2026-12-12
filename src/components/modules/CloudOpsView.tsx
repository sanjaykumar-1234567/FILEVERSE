import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  CheckCircle2,
  Download,
  Server,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { listSystemEvents, SystemEvent } from '../../services/events/eventBus';
import { listWorkflowRuns, WorkflowRunRecord } from '../../services/events/workflowEngine';
import { listPipelineJobs, PipelineJob } from '../../services/jobs/jobQueueService';
import { formatBytes } from '../../utils/format';

export const CloudOpsView: React.FC = () => {
  const { files, activities } = useFileverse();

  const [events, setEvents] = useState<SystemEvent[]>([]);
  const [runs, setRuns] = useState<WorkflowRunRecord[]>([]);
  const [jobs, setJobs] = useState<PipelineJob[]>([]);
  const [quota, setQuota] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    listSystemEvents(150).then(setEvents);
    listWorkflowRuns().then(setRuns);
    listPipelineJobs().then(setJobs);
    if (navigator.storage?.estimate) {
      navigator.storage.estimate().then((est) => {
        setQuota({ usage: est.usage || 0, quota: est.quota || 0 });
      });
    }
  }, [files, activities]);

  const healthChecks = useMemo(
    () => [
      { name: 'IndexedDB Engine', ok: typeof indexedDB !== 'undefined' },
      { name: 'Web Crypto (SHA-256)', ok: typeof crypto !== 'undefined' && Boolean(crypto.subtle) },
      { name: 'Web Workers', ok: typeof Worker !== 'undefined' },
      { name: 'Storage Quota API', ok: Boolean(navigator.storage?.estimate) },
    ],
    []
  );

  const errorEvents = useMemo(() => events.filter((e) => e.status === 'failed'), [events]);

  const moduleEventChart = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of events) {
      map.set(e.sourceModule, (map.get(e.sourceModule) || 0) + 1);
    }
    return Array.from(map.entries()).map(([module, count]) => ({ module, count }));
  }, [events]);

  const latencyChart = useMemo(() => {
    const combined = [
      ...runs.slice(0, 6).map((r) => ({ name: r.workflowName.slice(0, 12), ms: r.durationMs })),
      ...jobs
        .filter((j) => j.durationMs !== undefined)
        .slice(0, 6)
        .map((j) => ({ name: j.fileName.slice(0, 12), ms: j.durationMs || 0 })),
    ];
    return combined.slice(0, 10);
  }, [runs, jobs]);

  const handleExportDiagnostics = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      healthChecks,
      storageQuota: quota,
      totalFiles: files.length,
      recordedEventsCount: events.length,
      failedEventsCount: errorEvents.length,
      recentEvents: events.slice(0, 50),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fileverse-cloudops-diagnostics-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page-transition space-y-5">
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <Server className="h-3.5 w-3.5" />
            CloudOps • System Observability Center
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Local Telemetry, Health Checks &amp; Latency</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Displays real measured browser &amp; application metrics (IndexedDB, quota, job/workflow latency, error logs) behind a CloudWatch-ready MetricsProvider abstraction.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportDiagnostics}
          className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
        >
          <Download className="h-4 w-4" /> Export Diagnostic Report
        </button>
      </div>

      {/* Health Checks */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {healthChecks.map((hc) => (
          <div key={hc.name} className="glass-card flex items-center justify-between rounded-2xl p-4 text-xs">
            <span className="font-semibold text-white">{hc.name}</span>
            <span className={`inline-flex items-center gap-1 font-bold ${hc.ok ? 'text-[#10B981]' : 'text-red-400'}`}>
              <CheckCircle2 className="h-3.5 w-3.5" />
              {hc.ok ? 'Healthy' : 'Unavailable'}
            </span>
          </div>
        ))}
      </div>

      {/* Quota + Event Stats */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-[#8E9BB8]">Browser Storage Quota Used</div>
          <div className="mt-1 text-lg font-extrabold text-[#00E5FF]">
            {quota ? `${formatBytes(quota.usage)} / ${formatBytes(quota.quota)}` : 'Unavailable'}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-[#8E9BB8]">Structured System Events</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{events.length}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-[#8E9BB8]">Failed Operations Logged</div>
          <div className="mt-1 text-2xl font-extrabold text-red-400">{errorEvents.length}</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="glass-card rounded-2xl p-5">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            System Events by Module
          </h3>
          {moduleEventChart.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#8E9BB8]">No structured events recorded yet.</p>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={moduleEventChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="module" stroke="#8E9BB8" fontSize={11} />
                  <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                  <Bar dataKey="count" fill="#3478FF" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Measured Processing Latency (ms)
          </h3>
          {latencyChart.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#8E9BB8]">Run workflows or pipeline jobs to measure latency.</p>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={latencyChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="name" stroke="#8E9BB8" fontSize={10} />
                  <YAxis stroke="#8E9BB8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                  <Bar dataKey="ms" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Live Event Stream */}
      <div className="glass-card rounded-2xl p-5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
          <Activity className="h-4 w-4" /> Real-Time Application Event Log
        </div>
        <div className="max-h-56 space-y-1.5 overflow-y-auto text-[11px]">
          {events.slice(0, 20).map((e) => (
            <div key={e.id} className="flex justify-between rounded-lg bg-[#070B18] px-3 py-2">
              <span className="text-white">
                <span className={e.status === 'failed' ? 'text-red-400' : 'text-[#10B981]'}>[{e.status}]</span>{' '}
                <span className="text-[#00E5FF]">{e.sourceModule}</span> • {e.eventType}
              </span>
              <span className="text-[#8E9BB8]">{new Date(e.timestamp).toLocaleTimeString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

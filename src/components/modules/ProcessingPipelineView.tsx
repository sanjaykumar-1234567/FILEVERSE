import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Cpu,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import {
  createPipelineJob,
  JobPriority,
  listPipelineJobs,
  PipelineJob,
  runPipelineForFile,
  sortJobQueue,
} from '../../services/jobs/jobQueueService';

export const ProcessingPipelineView: React.FC = () => {
  const { files, updateFile, logActivity, pushToast } = useFileverse();

  const [jobs, setJobs] = useState<PipelineJob[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [priority, setPriority] = useState<JobPriority>('normal');
  const [concurrency, setConcurrency] = useState(2);
  const [running, setRunning] = useState(false);
  const cancelledIdsRef = useRef<Set<string>>(new Set());

  const loadJobs = useCallback(async () => {
    setJobs(await listPipelineJobs());
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const statusChart = useMemo(() => {
    const counts = { queued: 0, running: 0, completed: 0, failed: 0, cancelled: 0 };
    for (const j of jobs) counts[j.status]++;
    return [
      { status: 'Queued', count: counts.queued },
      { status: 'Running', count: counts.running },
      { status: 'Completed', count: counts.completed },
      { status: 'Failed', count: counts.failed },
      { status: 'Cancelled', count: counts.cancelled },
    ];
  }, [jobs]);

  const executeQueue = async (queueToRun: PipelineJob[]) => {
    setRunning(true);
    const sorted = sortJobQueue(queueToRun);
    let cursor = 0;

    const workerLoop = async () => {
      while (cursor < sorted.length) {
        const job = sorted[cursor++];
        const file = files.find((f) => f.id === job.fileId);
        if (!file) continue;

        const { updatedFile } = await runPipelineForFile(
          job,
          file,
          () => cancelledIdsRef.current.has(job.id),
          (prog) =>
            setJobs((prev) => {
              const exists = prev.some((x) => x.id === prog.id);
              return exists ? prev.map((x) => (x.id === prog.id ? prog : x)) : [prog, ...prev];
            })
        );
        if (updatedFile) {
          await updateFile(updatedFile);
        }
      }
    };

    try {
      await Promise.all(
        Array.from({ length: Math.max(1, Math.min(4, concurrency)) }, () => workerLoop())
      );
      await logActivity('Batch pipeline completed', `${sorted.length} job(s)`, 'pipeline');
      pushToast({ type: 'success', title: `Processed ${sorted.length} pipeline job(s)` });
    } finally {
      setRunning(false);
    }
  };

  const handleEnqueueAndRun = async () => {
    const targets =
      selectedIds.length > 0
        ? files.filter((f) => selectedIds.includes(f.id))
        : files.slice(0, 4);

    if (targets.length === 0) {
      pushToast({ type: 'warning', title: 'No files available to process' });
      return;
    }

    const newJobs = targets.map((f) => createPipelineJob(f, priority));
    setJobs((prev) => [...newJobs, ...prev]);
    await executeQueue(newJobs);
  };

  const handleRetryJob = async (job: PipelineJob) => {
    cancelledIdsRef.current.delete(job.id);
    const reset: PipelineJob = { ...job, status: 'queued', progress: 0, error: undefined };
    await executeQueue([reset]);
  };

  return (
    <div className="page-transition space-y-5">
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <Cpu className="h-3.5 w-3.5" />
            File Processing Pipeline • Async Job Queue
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Controlled-Concurrency Batch Orchestrator</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Runs Upload/Hash → Extract/OCR → DocuMind Classify &amp; Summarize with real job states, prioritization, cancellation, and retries behind a JobQueueProvider interface.
          </p>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={handleEnqueueAndRun}
          className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Play className="h-4 w-4" />
          {running ? 'Processing Batch...' : 'Enqueue & Run Batch'}
        </button>
      </div>

      {/* Controls & Chart */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-5 lg:col-span-6 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Batch Configuration
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="mb-1 block text-[#8E9BB8]">Job Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as JobPriority)}
                className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-white"
              >
                <option value="high">High Priority</option>
                <option value="normal">Normal Priority</option>
                <option value="low">Low Priority</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[#8E9BB8]">Max Parallel Workers ({concurrency})</label>
              <input
                type="range"
                min={1}
                max={4}
                value={concurrency}
                onChange={(e) => setConcurrency(Number(e.target.value))}
                className="w-full mt-2"
              />
            </div>
          </div>

          <div className="max-h-32 overflow-y-auto rounded-xl border border-white/10 bg-[#070B18]/80 p-2.5 flex flex-wrap gap-1.5">
            {files.map((f) => {
              const active = selectedIds.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() =>
                    setSelectedIds((prev) =>
                      prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]
                    )
                  }
                  className={`rounded-lg px-2 py-1 text-[11px] ${
                    active ? 'bg-[#3478FF] text-white' : 'bg-white/5 text-[#CBD5E1]'
                  }`}
                >
                  {f.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 lg:col-span-6">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Queue State Distribution
          </h3>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="status" stroke="#8E9BB8" fontSize={11} />
                <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                <Bar dataKey="count" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Job Queue */}
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
          Job Queue &amp; Logs ({jobs.length})
        </h3>
        {jobs.length === 0 ? (
          <p className="text-xs text-[#8E9BB8]">No jobs enqueued yet.</p>
        ) : (
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {jobs.map((j) => (
              <div key={j.id} className="rounded-xl border border-white/10 bg-[#070B18]/80 p-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{j.fileName}</span>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase text-[#8E9BB8]">
                      {j.priority}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        j.status === 'completed'
                          ? 'bg-[#10B981]/20 text-[#10B981]'
                          : j.status === 'failed' || j.status === 'cancelled'
                            ? 'bg-red-500/20 text-red-300'
                            : 'bg-[#3478FF]/20 text-[#00E5FF]'
                      }`}
                    >
                      {j.status} ({j.progress}%)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {j.durationMs !== undefined && (
                      <span className="text-[11px] text-[#8E9BB8]">{j.durationMs}ms</span>
                    )}
                    {j.status === 'running' && (
                      <button
                        type="button"
                        onClick={() => cancelledIdsRef.current.add(j.id)}
                        className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-0.5 text-[11px] text-red-300"
                      >
                        <Square className="h-3 w-3" /> Cancel
                      </button>
                    )}
                    {(j.status === 'failed' || j.status === 'cancelled') && (
                      <button
                        type="button"
                        onClick={() => handleRetryJob(j)}
                        className="inline-flex items-center gap-1 rounded bg-[#3478FF]/20 px-2 py-0.5 text-[11px] text-[#00E5FF]"
                      >
                        <RotateCcw className="h-3 w-3" /> Retry
                      </button>
                    )}
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full bg-gradient-to-r from-[#3478FF] to-[#00E5FF] transition-all"
                    style={{ width: `${j.progress}%` }}
                  />
                </div>
                <div className="text-[11px] text-[#8E9BB8]">{j.logs.join(' • ')}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

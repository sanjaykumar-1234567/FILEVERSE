import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  ArrowRight,
  FlaskConical,
  Play,
  Plus,
  Trash2,
  Workflow,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import {
  AutomationWorkflow,
  deleteWorkflow,
  executeWorkflowOnFile,
  listWorkflowRuns,
  listWorkflows,
  saveWorkflow,
  WorkflowActionType,
  WorkflowConditionType,
  WorkflowRunRecord,
  WorkflowTriggerType,
} from '../../services/events/workflowEngine';
import { createId } from '../../utils/format';

export const EventFlowView: React.FC = () => {
  const { files, logActivity, pushToast } = useFileverse();

  const [workflows, setWorkflows] = useState<AutomationWorkflow[]>([]);
  const [runs, setRuns] = useState<WorkflowRunRecord[]>([]);
  const [testFileId, setTestFileId] = useState<string>(() => files[0]?.id || '');

  // Builder state
  const [showBuilder, setShowBuilder] = useState(false);
  const [wfName, setWfName] = useState('');
  const [trigger, setTrigger] = useState<WorkflowTriggerType>('file.uploaded');
  const [condType, setCondType] = useState<WorkflowConditionType>('extension_is');
  const [condVal, setCondVal] = useState('pdf');
  const [actions, setActions] = useState<WorkflowActionType[]>(['verify_hash', 'classify_and_summarize', 'notify_user']);

  const loadData = useCallback(async () => {
    const [wfs, rns] = await Promise.all([listWorkflows(), listWorkflowRuns()]);
    setWorkflows(wfs);
    setRuns(rns);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const runStatsChart = useMemo(() => {
    const ok = runs.filter((r) => r.status === 'completed').length;
    const skipped = runs.filter((r) => r.status === 'skipped').length;
    const failed = runs.filter((r) => r.status === 'failed').length;
    return [
      { status: 'Completed', count: ok },
      { status: 'Skipped', count: skipped },
      { status: 'Failed', count: failed },
    ];
  }, [runs]);

  const handleToggleWorkflow = async (wf: AutomationWorkflow) => {
    const updated = { ...wf, enabled: !wf.enabled };
    await saveWorkflow(updated);
    setWorkflows((prev) => prev.map((w) => (w.id === wf.id ? updated : w)));
  };

  const handleCreateWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfName.trim() || actions.length === 0) return;
    const wf: AutomationWorkflow = {
      id: createId('wf'),
      name: wfName.trim(),
      enabled: true,
      trigger,
      condition: { type: condType, value: condVal.trim() || undefined },
      actions,
      createdAt: Date.now(),
    };
    await saveWorkflow(wf);
    await loadData();
    setWfName('');
    setShowBuilder(false);
    pushToast({ type: 'success', title: `Workflow "${wf.name}" created` });
  };

  const handleRunWorkflow = async (wf: AutomationWorkflow, dryRun: boolean) => {
    const file = files.find((f) => f.id === testFileId) || files[0];
    if (!file) {
      pushToast({ type: 'warning', title: 'Upload a file first to run workflows' });
      return;
    }
    const run = await executeWorkflowOnFile(wf, file, { dryRun });
    setRuns((prev) => [run, ...prev]);
    await logActivity(
      dryRun ? 'EventFlow dry-run' : 'EventFlow executed',
      `${wf.name} on ${file.name} (${run.status})`,
      'eventflow'
    );
    pushToast({
      type: run.status === 'failed' ? 'error' : 'success',
      title: `${dryRun ? 'Test Preview' : 'Workflow Run'}: ${run.status.toUpperCase()}`,
      description: run.stepsExecuted.join(' → '),
    });
  };

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <Workflow className="h-3.5 w-3.5" />
            EventFlow • Local Automation Engine
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Event-Driven Workflows (Trigger → Condition → Actions)</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Runs locally via LocalEventBus behind an EventProvider abstraction ready for future AWS EventBridge / Step Functions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowBuilder((v) => !v)}
          className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> New Workflow
        </button>
      </div>

      {/* Visual Workflow Builder */}
      {showBuilder && (
        <form onSubmit={handleCreateWorkflow} className="glass-card rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white">Visual Workflow Builder</h3>
          <input
            required
            value={wfName}
            onChange={(e) => setWfName(e.target.value)}
            placeholder="Workflow Name (e.g. Auto-Summarize Large PDFs)"
            className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3.5 py-2 text-xs text-white"
          />

          <div className="grid gap-3 md:grid-cols-3">
            {/* Trigger Node */}
            <div className="rounded-xl border border-[#3478FF]/35 bg-[#070B18]/80 p-3 space-y-2">
              <div className="text-[10px] font-bold uppercase text-[#00E5FF]">1. Trigger Node</div>
              <select
                value={trigger}
                onChange={(e) => setTrigger(e.target.value as WorkflowTriggerType)}
                className="w-full rounded-lg border border-white/15 bg-[#0D1528] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="file.uploaded">File Uploaded</option>
                <option value="pdf.detected">New PDF Detected</option>
                <option value="duplicate.detected">Duplicate Detected</option>
                <option value="expiry.approaching">Expiry Approaching</option>
                <option value="image.uploaded">Image Uploaded</option>
                <option value="file.renamed">File Renamed</option>
                <option value="backup.completed">Backup Completed</option>
              </select>
            </div>

            {/* Condition Node */}
            <div className="rounded-xl border border-[#8B5CF6]/35 bg-[#070B18]/80 p-3 space-y-2">
              <div className="text-[10px] font-bold uppercase text-[#DDD6FE]">2. Condition Node</div>
              <select
                value={condType}
                onChange={(e) => setCondType(e.target.value as WorkflowConditionType)}
                className="w-full rounded-lg border border-white/15 bg-[#0D1528] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="always">Always Match</option>
                <option value="extension_is">Extension Equals</option>
                <option value="category_is">Category Equals</option>
                <option value="size_gt_kb">Size Greater Than (KB)</option>
              </select>
              {condType !== 'always' && (
                <input
                  value={condVal}
                  onChange={(e) => setCondVal(e.target.value)}
                  placeholder="Value (e.g. pdf or Image or 500)"
                  className="w-full rounded-lg border border-white/15 bg-[#0D1528] px-2.5 py-1.5 text-xs text-white"
                />
              )}
            </div>

            {/* Action Nodes */}
            <div className="rounded-xl border border-[#10B981]/35 bg-[#070B18]/80 p-3 space-y-2">
              <div className="text-[10px] font-bold uppercase text-[#10B981]">3. Action Nodes</div>
              {(
                [
                  ['verify_hash', 'Verify SHA-256'],
                  ['classify_and_summarize', 'Classify & Summarize'],
                  ['suggest_folder', 'Suggest AutoPilot Folder'],
                  ['notify_user', 'Notify User'],
                ] as Array<[WorkflowActionType, string]>
              ).map(([id, label]) => (
                <label key={id} className="flex items-center gap-2 text-xs text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={actions.includes(id)}
                    onChange={() =>
                      setActions((prev) =>
                        prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]
                      )
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="rounded-xl border border-white/10 px-4 py-2 text-xs text-[#8E9BB8]"
            >
              Cancel
            </button>
            <button type="submit" className="neon-btn-primary rounded-xl px-4 py-2 text-xs font-semibold text-white">
              Save Workflow
            </button>
          </div>
        </form>
      )}

      {/* Target File for Testing / Execution */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-xs">
        <span className="font-semibold text-[#8E9BB8]">Target File for Test / Execution:</span>
        <select
          value={testFileId || files[0]?.id || ''}
          onChange={(e) => setTestFileId(e.target.value)}
          className="flex-1 max-w-md rounded-xl border border-white/15 bg-[#070B18] px-3 py-1.5 text-xs text-white"
        >
          {files.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({f.extension.toUpperCase()})
            </option>
          ))}
        </select>
      </div>

      {/* Workflows List + Execution Chart */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          {workflows.map((wf) => (
            <div key={wf.id} className="glass-card rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">{wf.name}</span>
                <button
                  type="button"
                  onClick={() => handleToggleWorkflow(wf)}
                  className={`rounded-lg px-2.5 py-0.5 text-[10px] font-bold ${
                    wf.enabled ? 'bg-[#10B981]/20 text-[#10B981]' : 'bg-white/10 text-[#8E9BB8]'
                  }`}
                >
                  {wf.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="rounded bg-[#3478FF]/20 px-2 py-0.5 text-[#00E5FF]">{wf.trigger}</span>
                <ArrowRight className="h-3 w-3 text-[#8E9BB8]" />
                <span className="rounded bg-[#8B5CF6]/20 px-2 py-0.5 text-[#DDD6FE]">
                  {wf.condition.type}{wf.condition.value ? `: ${wf.condition.value}` : ''}
                </span>
                <ArrowRight className="h-3 w-3 text-[#8E9BB8]" />
                <span className="rounded bg-[#10B981]/20 px-2 py-0.5 text-[#10B981]">
                  {wf.actions.join(' + ')}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleRunWorkflow(wf, true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-[#00E5FF]"
                >
                  <FlaskConical className="h-3 w-3" /> Test (Dry Run)
                </button>
                <button
                  type="button"
                  disabled={!wf.enabled}
                  onClick={() => handleRunWorkflow(wf, false)}
                  className="neon-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                >
                  <Play className="h-3 w-3" /> Run Now
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteWorkflow(wf.id);
                    await loadData();
                  }}
                  className="ml-auto rounded-lg bg-white/5 p-1.5 text-red-300 hover:bg-red-500/20"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="glass-card rounded-2xl p-5 lg:col-span-5 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Execution Statistics ({runs.length} runs)
          </h3>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={runStatsChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="status" stroke="#8E9BB8" fontSize={11} />
                <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                <Bar dataKey="count" fill="#00E5FF" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="max-h-48 space-y-1.5 overflow-y-auto text-[11px]">
            {runs.slice(0, 8).map((r) => (
              <div key={r.id} className="rounded-lg border border-white/5 bg-[#070B18] p-2">
                <div className="flex justify-between font-semibold text-white">
                  <span>{r.workflowName}</span>
                  <span className={r.status === 'completed' ? 'text-[#10B981]' : 'text-amber-300'}>
                    {r.status} ({r.durationMs}ms)
                  </span>
                </div>
                <div className="text-[#8E9BB8]">{r.targetFileName} • {r.stepsExecuted.join(' → ')}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

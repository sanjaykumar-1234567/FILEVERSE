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
  AlertTriangle,
  Download,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { listSystemEvents, SystemEvent } from '../../services/events/eventBus';
import {
  evaluateFileRisks,
  IntegrityCheckItem,
  verifyLibraryIntegrity,
} from '../../services/security/secureStoreService';
import { computeDuplicateStats } from '../../services/analytics/analyticsService';

export const SecureStoreView: React.FC = () => {
  const { files, activities, logActivity, pushToast } = useFileverse();

  const [scanning, setScanning] = useState(false);
  const [integrityResults, setIntegrityResults] = useState<IntegrityCheckItem[]>([]);
  const [systemEvents, setSystemEvents] = useState<SystemEvent[]>([]);

  useEffect(() => {
    listSystemEvents(100).then(setSystemEvents);
  }, [activities]);

  const risks = useMemo(() => evaluateFileRisks(files), [files]);
  const duplicates = useMemo(() => computeDuplicateStats(files), [files]);

  const integritySummary = useMemo(() => {
    const verified = integrityResults.filter((r) => r.status === 'verified').length;
    const mismatch = integrityResults.filter((r) => r.status === 'hash-mismatch').length;
    const noBinary = integrityResults.filter((r) => r.status === 'no-binary').length;
    return { verified, mismatch, noBinary };
  }, [integrityResults]);

  const handleRunIntegrityCheck = async () => {
    setScanning(true);
    try {
      const res = await verifyLibraryIntegrity(files);
      setIntegrityResults(res);
      setSystemEvents(await listSystemEvents(100));
      await logActivity('SecureStore SHA-256 audit', `${res.length} files checked`, 'securestore');
      pushToast({
        type: res.some((r) => r.status === 'hash-mismatch') ? 'error' : 'success',
        title: 'SHA-256 Integrity Scan Complete',
        description: `${res.filter((r) => r.status === 'verified').length} verified, ${res.filter((r) => r.status === 'hash-mismatch').length} changed.`,
      });
    } finally {
      setScanning(false);
    }
  };

  const handleExportAuditReport = () => {
    const report = {
      generatedAt: new Date().toISOString(),
      securityModel: 'Local browser IndexedDB audit (no OS surveillance or hardware encryption at rest)',
      integritySummary,
      integrityResults,
      riskIndicators: risks,
      duplicateGroups: duplicates.duplicateGroups,
      recentActivities: activities.slice(0, 40),
      systemEvents: systemEvents.slice(0, 50),
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fileverse-security-audit-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page-transition space-y-5">
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#D6B66A]/40 bg-[#D6B66A]/15 px-3 py-1 text-[11px] font-semibold text-[#D6B66A]">
            <ShieldCheck className="h-3.5 w-3.5" />
            SecureStore • Security &amp; Audit Center
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">SHA-256 Integrity, Risk Indicators &amp; Audit Logs</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Verifies stored binary SHA-256 hashes, flags sensitive patterns, and exports audit trails. Does not claim OS antivirus or hardware encryption at rest.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportAuditReport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#00E5FF]"
          >
            <Download className="h-3.5 w-3.5" /> Export Audit JSON
          </button>
          <button
            type="button"
            disabled={scanning}
            onClick={handleRunIntegrityCheck}
            className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            Verify All SHA-256 Hashes
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] text-[#8E9BB8]">Files Verified (SHA-256)</div>
          <div className="mt-1 text-2xl font-extrabold text-[#10B981]">{integritySummary.verified}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] text-[#8E9BB8]">Changed / Mismatched Hashes</div>
          <div className="mt-1 text-2xl font-extrabold text-red-400">{integritySummary.mismatch}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] text-[#8E9BB8]">Duplicate Content Groups</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-300">{duplicates.duplicateGroups}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] text-[#8E9BB8]">Files Flagged for Review</div>
          <div className="mt-1 text-2xl font-extrabold text-[#00E5FF]">{risks.length}</div>
        </div>
      </div>

      {/* Chart + Risk Indicators */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-5 lg:col-span-5">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Security &amp; Integrity Breakdown
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[
                  { name: 'Verified', count: integritySummary.verified },
                  { name: 'Mismatch', count: integritySummary.mismatch },
                  { name: 'Risk Flagged', count: risks.length },
                  { name: 'Dup Groups', count: duplicates.duplicateGroups },
                ]}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                <Bar dataKey="count" fill="#D6B66A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 lg:col-span-7 space-y-3">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
            <ShieldAlert className="h-4 w-4" /> File Risk Indicators ({risks.length})
          </h3>
          {risks.length === 0 ? (
            <p className="text-xs text-[#10B981]">No unencrypted secret keys or risky patterns flagged.</p>
          ) : (
            <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
              {risks.map((r) => (
                <div key={r.fileId} className="rounded-xl border border-amber-500/25 bg-[#070B18]/80 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{r.fileName}</span>
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                      {r.riskLevel}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-[#CBD5E1]">{r.reasons.join(' • ')}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Audit Timeline */}
      <div className="glass-card rounded-2xl p-5 space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
          Security &amp; File Activity Timeline
        </h3>
        <div className="max-h-56 space-y-1.5 overflow-y-auto text-[11px]">
          {activities.slice(0, 15).map((a) => (
            <div key={a.id} className="flex justify-between rounded-lg bg-[#070B18] px-3 py-2">
              <span className="text-white">
                <span className="text-[#00E5FF] uppercase">[{a.module}]</span> {a.action} — {a.target}
              </span>
              <span className="text-[#8E9BB8]">{new Date(a.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Calculator, Info, TrendingUp } from 'lucide-react';
import { StorageSnapshot } from '../../services/analytics/analyticsService';
import {
  projectStorageGrowth,
  simulateStorageSavings,
} from '../../services/analytics/simulationService';
import { FileRecord } from '../../types/fileverse';
import { formatBytes } from '../../utils/format';

interface SimulationPanelProps {
  files: FileRecord[];
  snapshots: StorageSnapshot[];
}

export const SimulationPanel: React.FC<SimulationPanelProps> = ({ files, snapshots }) => {
  const [removeDuplicates, setRemoveDuplicates] = useState(true);
  const [archiveAging90d, setArchiveAging90d] = useState(false);
  const [archiveLarge5Mb, setArchiveLarge5Mb] = useState(false);

  const sim = useMemo(
    () =>
      simulateStorageSavings(files, {
        removeDuplicates,
        archiveAging90d,
        archiveLarge5Mb,
      }),
    [files, removeDuplicates, archiveAging90d, archiveLarge5Mb]
  );

  const growth = useMemo(() => projectStorageGrowth(snapshots), [snapshots]);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Storage Savings Simulator */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[#00E5FF]" />
            <h3 className="text-sm font-bold text-white">Storage Optimization Simulator</h3>
          </div>
          <span className="rounded bg-[#3478FF]/20 px-2 py-0.5 text-[10px] font-semibold text-[#00E5FF]">
            Simulation Only
          </span>
        </div>

        <p className="text-[11px] text-[#8E9BB8]">
          Select hypothetical cleanup actions to estimate recoverable space from actual file sizes. Nothing is deleted.
        </p>

        <div className="space-y-2 text-xs">
          <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#070B18]/80 p-3 cursor-pointer">
            <span className="flex items-center gap-2 text-white">
              <input
                type="checkbox"
                checked={removeDuplicates}
                onChange={(e) => setRemoveDuplicates(e.target.checked)}
              />
              Review &amp; remove exact duplicates
            </span>
            <span className="text-[#10B981] font-semibold">
              {formatBytes(sim.recoverableDuplicateBytes)}
            </span>
          </label>

          <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#070B18]/80 p-3 cursor-pointer">
            <span className="flex items-center gap-2 text-white">
              <input
                type="checkbox"
                checked={archiveAging90d}
                onChange={(e) => setArchiveAging90d(e.target.checked)}
              />
              Archive files untouched &gt; 90 days
            </span>
            <span className="text-[#00E5FF] font-semibold">
              {formatBytes(sim.agingFilesBytes)}
            </span>
          </label>

          <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#070B18]/80 p-3 cursor-pointer">
            <span className="flex items-center gap-2 text-white">
              <input
                type="checkbox"
                checked={archiveLarge5Mb}
                onChange={(e) => setArchiveLarge5Mb(e.target.checked)}
              />
              Review large files (&ge; 5 MB)
            </span>
            <span className="text-[#D6B66A] font-semibold">
              {formatBytes(sim.largeFilesBytes)}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 p-3 text-xs">
          <div>
            <div className="text-[10px] text-[#8E9BB8]">Current</div>
            <div className="font-bold text-white">{formatBytes(sim.currentTotalBytes)}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8E9BB8]">Est. Savings</div>
            <div className="font-bold text-[#10B981]">
              {formatBytes(sim.estimatedSavingsBytes)} ({sim.estimatedSavingsPct}%)
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8E9BB8]">Projected</div>
            <div className="font-bold text-[#00E5FF]">{formatBytes(sim.projectedBytesAfterSelected)}</div>
          </div>
        </div>
      </div>

      {/* Storage Growth Projection */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#8B5CF6]" />
            <h3 className="text-sm font-bold text-white">Storage Growth Projection</h3>
          </div>
          <span className="rounded bg-[#8B5CF6]/20 px-2 py-0.5 text-[10px] font-semibold text-[#DDD6FE]">
            Estimate
          </span>
        </div>

        {growth.available ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-white/10 bg-[#070B18]/80 p-3">
                <div className="text-[10px] text-[#8E9BB8]">Est. 30-Day Total</div>
                <div className="mt-1 text-base font-bold text-[#00E5FF]">
                  {formatBytes(growth.projected30dBytes || 0)}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#070B18]/80 p-3">
                <div className="text-[10px] text-[#8E9BB8]">Est. 90-Day Total</div>
                <div className="mt-1 text-base font-bold text-[#8B5CF6]">
                  {formatBytes(growth.projected90dBytes || 0)}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-[#070B18]/60 p-3 text-[11px] text-[#CBD5E1]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
              <span>{growth.assumptions}</span>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#070B18]/75 p-4 text-xs text-[#CBD5E1] space-y-2">
            <p className="font-semibold text-white">Collecting Historical Snapshots</p>
            <p className="text-[11px] text-[#8E9BB8]">{growth.reason}</p>
            <p className="text-[10px] text-[#8E9BB8] italic">Assumptions: {growth.assumptions}</p>
          </div>
        )}
      </div>
    </div>
  );
};

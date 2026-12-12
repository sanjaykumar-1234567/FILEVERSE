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
import { Coins, Gauge, Lightbulb, Sliders } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import {
  computeLibraryAnalytics,
  listStorageSnapshots,
  StorageSnapshot,
} from '../../services/analytics/analyticsService';
import {
  computeStorageEfficiency,
  generateAllocationRecommendations,
  simulateCompressionSavings,
} from '../../services/analytics/storageOptimizerService';
import { formatBytes } from '../../utils/format';
import { SimulationPanel } from '../analytics/SimulationPanel';

export const StorageOptimizerView: React.FC = () => {
  const { files, folders, activities, workspaces } = useFileverse();
  const [snapshots, setSnapshots] = useState<StorageSnapshot[]>([]);
  const [textRatio, setTextRatio] = useState(55);
  const [imgRatio, setImgRatio] = useState(25);

  useEffect(() => {
    listStorageSnapshots().then(setSnapshots);
  }, [files]);

  const stats = useMemo(
    () => computeLibraryAnalytics(files, folders, activities, workspaces, []),
    [files, folders, activities, workspaces]
  );
  const efficiency = useMemo(() => computeStorageEfficiency(files), [files]);
  const compression = useMemo(
    () => simulateCompressionSavings(files, textRatio, imgRatio),
    [files, textRatio, imgRatio]
  );
  const recommendations = useMemo(
    () => generateAllocationRecommendations(files, folders),
    [files, folders]
  );

  return (
    <div className="page-transition space-y-5">
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <Coins className="h-3.5 w-3.5" />
            Storage Intelligence &amp; Cost Optimizer
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Efficiency Score, Scenarios &amp; Compression Simulator</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Analyzes storage consumption, duplicate waste, and hypothetical optimization scenarios without ever auto-deleting files.
          </p>
        </div>

        <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[#10B981]">
            <Gauge className="h-4 w-4" /> Efficiency Score
          </div>
          <div className="mt-0.5 text-xl font-extrabold text-white">{efficiency.score} / 100</div>
        </div>
      </div>

      {/* Breakdown & Recommendations */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Storage by File Type (KB)
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.byCategory.map((c) => ({ name: c.name, kb: Math.round(c.bytes / 1024) }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                <YAxis stroke="#8E9BB8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                <Bar dataKey="kb" fill="#3478FF" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-[#8E9BB8]">{efficiency.criteriaNote}</p>
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-4">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#10B981]">
            <Lightbulb className="h-4 w-4" /> Allocation Recommendations
          </h3>
          <ul className="space-y-2 text-xs text-[#E2E8F0]">
            {recommendations.map((r, i) => (
              <li key={i} className="rounded-xl border border-white/10 bg-[#070B18]/75 p-3">
                • {r}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Compression Simulator */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#8B5CF6]" />
            <h3 className="text-sm font-bold text-white">Compression Savings Simulator</h3>
          </div>
          <span className="rounded bg-[#8B5CF6]/20 px-2 py-0.5 text-[10px] font-semibold text-[#DDD6FE]">
            Simulation Only
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 text-xs">
          <div>
            <label className="mb-1 block text-[#8E9BB8]">Assumed Text/Code Compression ({textRatio}%)</label>
            <input
              type="range"
              min={10}
              max={80}
              value={textRatio}
              onChange={(e) => setTextRatio(Number(e.target.value))}
              className="w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-[#8E9BB8]">Assumed PNG/Bitmap Optimization ({imgRatio}%)</label>
            <input
              type="range"
              min={5}
              max={60}
              value={imgRatio}
              onChange={(e) => setImgRatio(Number(e.target.value))}
              className="w-full"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-white/10 bg-[#070B18]/80 p-3.5 text-xs">
          <div>
            <div className="text-[#8E9BB8]">Eligible Compressible Bytes</div>
            <div className="mt-0.5 text-base font-bold text-white">{formatBytes(compression.compressibleBytes)}</div>
          </div>
          <div>
            <div className="text-[#8E9BB8]">Estimated Recoverable Space</div>
            <div className="mt-0.5 text-base font-bold text-[#10B981]">{formatBytes(compression.estimatedSavedBytes)}</div>
          </div>
        </div>
        <p className="text-[11px] text-[#8E9BB8]">{compression.assumptions}</p>
      </div>

      {/* Storage & Growth Simulation */}
      <SimulationPanel files={files} snapshots={snapshots} />
    </div>
  );
};

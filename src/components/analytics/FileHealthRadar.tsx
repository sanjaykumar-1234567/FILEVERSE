import React, { useMemo, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { Activity, Sliders } from 'lucide-react';
import { computeDuplicateStats } from '../../services/analytics/analyticsService';
import { FileRecord } from '../../types/fileverse';

interface FileHealthRadarProps {
  files: FileRecord[];
}

export const FileHealthRadar: React.FC<FileHealthRadarProps> = ({ files }) => {
  const [simOrganize, setSimOrganize] = useState(false);
  const [simDedupe, setSimDedupe] = useState(false);
  const [simIndex, setSimIndex] = useState(false);
  const [simSnapshot, setSimSnapshot] = useState(false);

  const { radarData, currentScore, simulatedScore } = useMemo(() => {
    const total = Math.max(1, files.length);
    const totalBytes = Math.max(1, files.reduce((s, f) => s + f.size, 0));
    const dup = computeDuplicateStats(files);

    const orgPct = Math.round((files.filter((f) => f.folderId !== null).length / total) * 100);
    const dedupePct = Math.max(0, Math.round((1 - dup.recoverableBytes / totalBytes) * 100));
    const indexable = files.filter((f) => f.category === 'Document' || f.category === 'Image');
    const indexedCount = indexable.filter(
      (f) => Boolean(f.extractedText?.trim() || f.ocrText?.trim() || f.summary)
    ).length;
    const indexPct = indexable.length > 0 ? Math.round((indexedCount / indexable.length) * 100) : 100;
    const vaultPct = Math.min(
      100,
      Math.round((files.filter((f) => f.vault?.enabled || f.tags.length >= 2).length / total) * 100)
    );
    const versionPct = Math.round(
      (files.filter((f) => (f.versions?.length || 0) > 1).length / total) * 100
    );

    const simOrg = simOrganize ? 100 : orgPct;
    const simDed = simDedupe ? 100 : dedupePct;
    const simIdx = simIndex ? 100 : indexPct;
    const simVer = simSnapshot ? Math.min(100, versionPct + 45) : versionPct;

    const data = [
      { metric: 'Organization', current: orgPct, simulated: simOrg },
      { metric: 'Deduplication', current: dedupePct, simulated: simDed },
      { metric: 'AI / OCR Index', current: indexPct, simulated: simIdx },
      { metric: 'Vault & Tags', current: vaultPct, simulated: vaultPct },
      { metric: 'Versioning', current: versionPct, simulated: simVer },
    ];

    const avg = (arr: number[]) => Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
    return {
      radarData: data,
      currentScore: files.length === 0 ? 0 : avg(data.map((d) => d.current)),
      simulatedScore: files.length === 0 ? 0 : avg(data.map((d) => d.simulated)),
    };
  }, [files, simOrganize, simDedupe, simIndex, simSnapshot]);

  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#00E5FF]" />
          <h3 className="text-sm font-bold text-white">Library Health Radar &amp; What-If Simulator</h3>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-lg bg-[#3478FF]/20 px-2.5 py-1 font-bold text-[#00E5FF]">
            Current: {currentScore}/100
          </span>
          {(simOrganize || simDedupe || simIndex || simSnapshot) && (
            <span className="rounded-lg bg-[#10B981]/20 px-2.5 py-1 font-bold text-[#10B981]">
              Simulated: {simulatedScore}/100
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12 items-center">
        <div className="h-64 w-full lg:col-span-7">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData}>
              <PolarGrid stroke="rgba(255,255,255,0.12)" />
              <PolarAngleAxis dataKey="metric" stroke="#CBD5E1" fontSize={11} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Radar name="Current" dataKey="current" stroke="#3478FF" fill="#3478FF" fillOpacity={0.35} />
              {(simOrganize || simDedupe || simIndex || simSnapshot) && (
                <Radar
                  name="Simulated"
                  dataKey="simulated"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.25}
                />
              )}
              <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        <div className="space-y-2 lg:col-span-5 text-xs">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8E9BB8]">
            <Sliders className="h-3.5 w-3.5 text-[#00E5FF]" /> What-If Improvements
          </div>
          {[
            { label: 'Approve AutoPilot folder moves', state: simOrganize, set: setSimOrganize },
            { label: 'Remove exact SHA-256 duplicates', state: simDedupe, set: setSimDedupe },
            { label: 'Index remaining docs & OCR images', state: simIndex, set: setSimIndex },
            { label: 'Save Time Machine snapshots', state: simSnapshot, set: setSimSnapshot },
          ].map((item) => (
            <label
              key={item.label}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-[#070B18]/80 p-2.5 text-[#CBD5E1] hover:border-[#3478FF]/40"
            >
              <input
                type="checkbox"
                checked={item.state}
                onChange={(e) => item.set(e.target.checked)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};

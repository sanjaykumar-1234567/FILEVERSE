import React from 'react';
import { FileRecord } from '../../types/fileverse';
import { formatBytes, getCategoryColor } from '../../utils/format';

interface ChartProps {
  files: FileRecord[];
}

export const StorageDistributionChart: React.FC<ChartProps> = ({ files }) => {
  const byCategory = files.reduce<Record<string, number>>((acc, f) => {
    acc[f.category] = (acc[f.category] || 0) + f.size;
    return acc;
  }, {});

  const entries = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const totalBytes = entries.reduce((sum, [, s]) => sum + s, 0) || 1;

  // Build SVG donut arcs
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
        <svg className="h-40 w-40 -rotate-90" viewBox="0 0 140 140">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="16"
          />
          {entries.map(([cat, size]) => {
            const pct = size / totalBytes;
            const dash = pct * circumference;
            const currentOffset = offset;
            offset += dash;
            const color = getCategoryColor(cat as FileRecord['category']);
            return (
              <circle
                key={cat}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth="16"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-currentOffset}
                strokeLinecap="butt"
              />
            );
          })}
        </svg>
        <div className="absolute text-center">
          <div className="text-sm font-bold text-white">{formatBytes(files.reduce((s, f) => s + f.size, 0))}</div>
          <div className="text-[10px] uppercase tracking-wider text-[#8E9BB8]">Total Used</div>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2.5">
        {entries.length === 0 ? (
          <p className="text-xs text-[#8E9BB8]">No files to analyze yet.</p>
        ) : (
          entries.map(([cat, size]) => {
            const pct = Math.round((size / totalBytes) * 100);
            const color = getCategoryColor(cat as FileRecord['category']);
            return (
              <div key={cat} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-[#F5F7FF]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                    {cat}
                  </span>
                  <span className="text-[#8E9BB8]">
                    {formatBytes(size)} ({pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: color }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export const FileTypeDistributionChart: React.FC<ChartProps> = ({ files }) => {
  const counts = files.reduce<Record<string, number>>((acc, f) => {
    const label = f.extension ? `.${f.extension.toUpperCase()}` : f.category;
    acc[label] = (acc[label] || 0) + 1;
    return acc;
  }, {});

  const sorted = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxCount = sorted[0]?.[1] || 1;

  const barColors = ['#3478FF', '#00E5FF', '#8B5CF6', '#D6B66A', '#10B981', '#FF5263'];

  return (
    <div className="space-y-3">
      {sorted.length === 0 ? (
        <p className="text-xs text-[#8E9BB8]">Upload files to view extension breakdown.</p>
      ) : (
        sorted.map(([ext, count], idx) => {
          const widthPct = Math.round((count / maxCount) * 100);
          const color = barColors[idx % barColors.length];
          return (
            <div key={ext} className="flex items-center gap-3">
              <div className="w-16 shrink-0 font-mono text-xs font-semibold text-[#F5F7FF]">{ext}</div>
              <div className="h-6 flex-1 overflow-hidden rounded-lg bg-white/5 p-0.5">
                <div
                  className="flex h-full items-center rounded-md px-2 text-[11px] font-bold text-white transition-all duration-500"
                  style={{
                    width: `${Math.max(widthPct, 12)}%`,
                    background: `linear-gradient(90deg, ${color}CC, ${color}88)`,
                  }}
                >
                  {count}
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};

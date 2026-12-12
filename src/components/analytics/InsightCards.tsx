import React from 'react';
import { AlertTriangle, ArrowUpRight, Info, Sparkles } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { SmartInsight } from '../../services/analytics/insightEngine';

interface InsightCardsProps {
  insights: SmartInsight[];
}

export const InsightCards: React.FC<InsightCardsProps> = ({ insights }) => {
  const { setActiveModule } = useFileverse();

  if (insights.length === 0) {
    return (
      <div className="glass-card rounded-2xl p-4 text-xs text-[#8E9BB8]">
        No actionable anomalies detected yet. Upload files or run analyses to generate live insights.
      </div>
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      {insights.map((ins) => (
        <div
          key={ins.id}
          className={`glass-card flex flex-col justify-between rounded-2xl p-4 border ${
            ins.severity === 'warning'
              ? 'border-amber-500/35 bg-amber-500/5'
              : 'border-[#3478FF]/25'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              {ins.severity === 'warning' ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              ) : ins.severity === 'success' ? (
                <Sparkles className="h-4 w-4 shrink-0 text-[#10B981]" />
              ) : (
                <Info className="h-4 w-4 shrink-0 text-[#00E5FF]" />
              )}
              <span>{ins.title}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#CBD5E1]">{ins.description}</p>
          </div>

          {ins.module && (
            <button
              type="button"
              onClick={() => setActiveModule(ins.module!)}
              className="mt-3 inline-flex items-center gap-1 self-start text-[11px] font-semibold text-[#00E5FF] hover:underline"
            >
              Open module <ArrowUpRight className="h-3 w-3" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
};

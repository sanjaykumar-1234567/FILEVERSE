import React from 'react';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useFileverse();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2.5">
      {toasts.map((t) => {
        const iconMap = {
          success: <CheckCircle2 className="h-5 w-5 text-[#10B981]" />,
          error: <AlertCircle className="h-5 w-5 text-[#FF5263]" />,
          warning: <AlertTriangle className="h-5 w-5 text-[#D6B66A]" />,
          info: <Info className="h-5 w-5 text-[#00E5FF]" />,
        };
        return (
          <div
            key={t.id}
            className="glass-card flex items-start gap-3 rounded-2xl p-3.5 shadow-2xl"
          >
            <div className="mt-0.5 shrink-0">{iconMap[t.type]}</div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white">{t.title}</div>
              {t.description && (
                <div className="mt-0.5 text-xs text-[#8E9BB8]">{t.description}</div>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="rounded-lg p-1 text-[#8E9BB8] hover:bg-white/5 hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

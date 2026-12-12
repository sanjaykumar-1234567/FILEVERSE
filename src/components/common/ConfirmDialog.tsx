import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';

export const ConfirmDialog: React.FC = () => {
  const { confirmState, closeConfirm } = useFileverse();
  const [busy, setBusy] = useState(false);

  if (!confirmState) return null;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await confirmState.onConfirm();
      closeConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="glass-card w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                confirmState.danger
                  ? 'bg-[#FF5263]/15 text-[#FF5263]'
                  : 'bg-[#3478FF]/15 text-[#00E5FF]'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-white">{confirmState.title}</h3>
          </div>
          <button
            onClick={closeConfirm}
            className="rounded-lg p-1 text-[#8E9BB8] hover:bg-white/5 hover:text-white"
            aria-label="Close confirmation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#8E9BB8]">{confirmState.message}</p>

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={closeConfirm}
            disabled={busy}
            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-[#F5F7FF] transition hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={busy}
            className={`rounded-xl px-4 py-2 text-sm font-semibold text-white transition ${
              confirmState.danger
                ? 'bg-[#FF5263] hover:bg-[#FF5263]/90'
                : 'neon-btn-primary'
            }`}
          >
            {busy ? 'Processing...' : confirmState.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};

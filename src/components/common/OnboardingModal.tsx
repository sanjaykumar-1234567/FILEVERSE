import React from 'react';
import {
  BrainCircuit,
  HardDrive,
  Image,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';

export const OnboardingModal: React.FC = () => {
  const { settings, updateSettings } = useFileverse();

  if (settings.hasCompletedOnboarding) return null;

  const dismiss = () => updateSettings({ hasCompletedOnboarding: true });

  const modules = [
    { icon: BrainCircuit, name: 'DocuMind AI', desc: 'Extract text, categorize & chat with docs', color: '#3478FF' },
    { icon: HardDrive, name: 'SpaceSaver', desc: 'SHA-256 duplicate & large-file cleanup', color: '#00E5FF' },
    { icon: ShieldCheck, name: 'VaultX', desc: 'Expiry reminders & sensitive doc organization', color: '#D6B66A' },
    { icon: Image, name: 'SnapSort', desc: 'Screenshot gallery & client-side OCR', color: '#8B5CF6' },
    { icon: Wrench, name: 'FileForge', desc: 'PDF merge/split/optimize & image studio', color: '#00E5FF' },
    { icon: Users, name: 'SyncSpace', desc: 'Collaboration workspaces & version history', color: '#3478FF' },
    { icon: Search, name: 'Findly', desc: 'Natural-language search across all files', color: '#8B5CF6' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="glass-card relative w-full max-w-2xl rounded-3xl p-6 sm:p-8">
        <button
          onClick={dismiss}
          className="absolute right-5 top-5 rounded-xl p-1.5 text-[#8E9BB8] hover:bg-white/5 hover:text-white"
          aria-label="Close welcome dialog"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3478FF] to-[#00E5FF] shadow-[0_0_25px_rgba(52,120,255,0.45)]">
            <Sparkles className="h-6 w-6 text-white" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-white">Welcome to FILEVERSE</h2>
            <p className="text-xs text-[#00E5FF]">
              Local-First Hybrid File Intelligence Platform
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#8E9BB8]">
          Your files stay private in your browser&apos;s <strong className="text-white">IndexedDB</strong> storage
          with zero cloud credentials required. Explore the pre-loaded <span className="text-[#D6B66A]">Demo Dataset</span> or
          upload your own PDFs, images, and documents to test all seven integrated modules.
        </p>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {modules.map((m) => {
            const Icon = m.icon;
            return (
              <div
                key={m.name}
                className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#070B18]/75 p-3"
              >
                <Icon className="h-5 w-5 shrink-0" style={{ color: m.color }} />
                <div>
                  <div className="text-xs font-bold text-white">{m.name}</div>
                  <div className="text-[11px] text-[#8E9BB8]">{m.desc}</div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[#8E9BB8]">
            You can toggle or reset demo data anytime in Settings.
          </span>
          <button
            onClick={dismiss}
            className="neon-btn-primary rounded-xl px-6 py-2.5 text-sm font-semibold text-white"
          >
            Enter FILEVERSE
          </button>
        </div>
      </div>
    </div>
  );
};

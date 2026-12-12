import React, { useEffect, useState } from 'react';
import { Cloud, Database, KeyRound, Moon, RefreshCw, Server, Sparkles, Sun } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { useTheme } from '../../context/ThemeContext';
import { formatBytes } from '../../utils/format';

export const SettingsView: React.FC = () => {
  const { settings, updateSettings, cloudStatus, resetDemoDataset, pushToast } = useFileverse();
  const { theme, setTheme } = useTheme();

  const [aiEnabled, setAiEnabled] = useState(Boolean(settings.aiEnabled));
  const [aiEndpoint, setAiEndpoint] = useState(settings.aiEndpoint || '');
  const [aiModel, setAiModel] = useState(settings.aiModel || 'gpt-4o-mini');
  const [aiApiKey, setAiApiKey] = useState(settings.aiApiKey || '');
  const [quota, setQuota] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then((est) => {
        setQuota({
          usage: est.usage || 0,
          quota: est.quota || 0,
        });
      });
    }
  }, []);

  const handleSaveAI = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      aiEnabled,
      aiEndpoint: aiEndpoint.trim(),
      aiModel: aiModel.trim() || 'gpt-4o-mini',
      aiApiKey: aiApiKey.trim(),
    });
    pushToast({
      type: 'success',
      title: 'AI settings saved locally',
      description:
        aiEnabled && aiApiKey.trim()
          ? 'External Generative AI enabled with your configured endpoint.'
          : 'DocuMind will use built-in local extractive summarization.',
    });
  };

  return (
    <div className="page-transition space-y-6">
      <div className="glass-card rounded-2xl p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-extrabold text-white">Platform Settings & Architecture</h2>
            <p className="mt-1 text-xs text-[#8E9BB8]">
              Configure theme appearance, local storage, demo data visibility, optional AI credentials, and hybrid cloud readiness.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-[#3478FF]/25 bg-[#070B18] p-1">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-label="Select Dark Theme"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                theme === 'dark'
                  ? 'neon-btn-primary text-white'
                  : 'text-[#8E9BB8] hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" /> Dark
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-label="Select Light Theme"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                theme === 'light'
                  ? 'neon-btn-primary text-white'
                  : 'text-[#8E9BB8] hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" /> Light
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Cloud & Hybrid Storage Status */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-[#00E5FF]" />
            <h3 className="text-base font-bold text-white">Cloud & Storage Adapter</h3>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#070B18]/80 p-4 text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-[#8E9BB8]">Active Mode</span>
              <span className="font-bold text-[#00E5FF]">
                {cloudStatus.mode === 'supabase-configured' ? 'Supabase Hybrid Configured' : 'Local-Only (IndexedDB)'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8E9BB8]">VITE_SUPABASE_URL</span>
              <span className="font-mono text-white">
                {cloudStatus.supabaseUrl ? 'Configured via .env' : 'Not set'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8E9BB8]">AWS S3 Adapter</span>
              <span className="text-[#8E9BB8]">Ready via StorageAdapter interface</span>
            </div>
          </div>

          {quota && (
            <div className="rounded-xl border border-white/10 bg-[#070B18]/80 p-4 text-xs">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <Database className="h-3.5 w-3.5 text-[#3478FF]" /> Browser Storage Quota
                </span>
                <span className="text-[#8E9BB8]">
                  {formatBytes(quota.usage)} / {formatBytes(quota.quota)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#3478FF] to-[#00E5FF]"
                  style={{ width: `${Math.min(100, Math.max(1, (quota.usage / (quota.quota || 1)) * 100))}%` }}
                />
              </div>
            </div>
          )}

          {/* Demo Data Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#070B18]/80 p-4 text-xs">
            <div>
              <div className="font-semibold text-white">Show Demo Sample Dataset</div>
              <div className="text-[11px] text-[#8E9BB8]">Clearly badged as DEMO across modules</div>
            </div>
            <button
              onClick={() => updateSettings({ showDemoData: !settings.showDemoData })}
              className={`rounded-xl px-3.5 py-1.5 font-semibold ${
                settings.showDemoData ? 'bg-[#10B981]/20 text-[#10B981]' : 'bg-white/10 text-[#8E9BB8]'
              }`}
            >
              {settings.showDemoData ? 'Enabled' : 'Hidden'}
            </button>
          </div>

          <button
            onClick={resetDemoDataset}
            className="inline-flex items-center gap-2 rounded-xl border border-[#3478FF]/35 bg-[#3478FF]/15 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#3478FF]/25"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Restore Default Demo Dataset
          </button>
        </div>

        {/* Optional AI API Configuration */}
        <form onSubmit={handleSaveAI} className="glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#8B5CF6]" />
            <h3 className="text-base font-bold text-white">Optional External AI Provider</h3>
          </div>
          <p className="text-xs text-[#8E9BB8]">
            DocuMind AI works 100% locally without any API keys. Optionally enable and configure an OpenAI-compatible
            endpoint (credentials stored only in your browser&apos;s local IndexedDB) for abstractive LLM summaries.
            Documents are never sent externally unless you explicitly enable this option.
          </p>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#070B18]/80 p-3.5 text-xs">
            <div>
              <div className="font-semibold text-white">Enable External Generative AI</div>
              <div className="text-[11px] text-[#8E9BB8]">
                Requires explicit consent; sends document chunks only when enabled
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAiEnabled((prev) => !prev)}
              className={`rounded-xl px-3.5 py-1.5 font-semibold transition ${
                aiEnabled ? 'bg-[#8B5CF6]/25 text-[#DDD6FE] border border-[#8B5CF6]/50' : 'bg-white/10 text-[#8E9BB8]'
              }`}
            >
              {aiEnabled ? 'Enabled' : 'Disabled (Local Only)'}
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#8E9BB8]">Chat Completions Endpoint</label>
            <input
              type="url"
              value={aiEndpoint}
              onChange={(e) => setAiEndpoint(e.target.value)}
              placeholder="https://api.openai.com/v1/chat/completions"
              className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3.5 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#8E9BB8]">Model Name</label>
            <input
              type="text"
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              placeholder="gpt-4o-mini"
              className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3.5 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs text-[#8E9BB8]">
              <KeyRound className="h-3.5 w-3.5" /> API Key (Optional)
            </label>
            <input
              type="password"
              value={aiApiKey}
              onChange={(e) => setAiApiKey(e.target.value)}
              placeholder="sk-..."
              className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3.5 py-2 text-xs text-white"
            />
          </div>

          <button
            type="submit"
            className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white"
          >
            <Server className="h-4 w-4" /> Save AI Configuration
          </button>
        </form>
      </div>
    </div>
  );
};
